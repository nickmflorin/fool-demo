import type { AgentKind, BoardState } from './state.ts';
import type { TreeNode, WorkTree } from './tree.ts';

import { lookup } from './lookup.ts';
import { agentKindOf } from './state.ts';

/**
 * Defines the skills a piece of work passes through, in order, with the agents each one runs.
 */
export const SkillNodes = [
  { agents: 'picks the issues', id: 'backlog-working' },
  { agents: 'issue-implementer', id: 'issues-implementing' },
  { agents: 'pr-reviewer and its lenses', id: 'pr-self-reviewing' },
  { agents: 'pr-reviewer and its lenses', id: 'pr-reviewing' },
  { agents: 'code-fixer', id: 'pr-addressing' },
  { agents: 'watches the checks run', id: 'pr-watching-ci' },
  { agents: 'code-fixer', id: 'pr-fixing-ci' },
  { agents: 'conflict-resolver', id: 'pr-rebasing' },
  { agents: 'drives it to merged', id: 'pr-landing' },
  { agents: 'the merge gate', id: 'pr-merging' },
] as const;

export type SkillId = (typeof SkillNodes)[number]['id'];

/**
 * Describes one piece of work in one skill: a pull request or an issue, whose it is, the agents on
 * it there, and the skill it came from.
 */
export interface SkillVisit {
  /**
   * The agents running there now, the one the skill launched first and those it launched after.
   */
  agents: { hollow: boolean; id: string; kind: AgentKind }[];
  arrived: number;
  developer: string;
  ended: null | number;
  from: null | SkillId;
  id: string;
  label: string;
  /**
   * Whether the work has gone to no other skill since.
   */
  latest: boolean;
  skill: SkillId;
}

const skillIdOf = (name: string): SkillId | undefined =>
  SkillNodes.find(skill => skill.id === name)?.id;

export const nodeAt = (tree: WorkTree, id: string): TreeNode | undefined => lookup(tree.nodes, id);

export const rootAt = (tree: WorkTree, login: string): string | undefined =>
  lookup(tree.roots, login);

const SkillOrigin = {
  'backlog-working': null,
  'issues-implementing': 'backlog-working',
  'pr-addressing': null,
  'pr-fixing-ci': null,
  'pr-landing': null,
  'pr-merging': null,
  'pr-rebasing': null,
  'pr-reviewing': null,
  'pr-self-reviewing': null,
  'pr-watching-ci': null,
} as const satisfies Record<SkillId, null | SkillId>;

/**
 * Tells whether an agent stands waiting for an answer, which the header does not count as running.
 */
export const isHeld = ({ state }: TreeNode): boolean => {
  switch (state) {
    case 'done':
    case 'failed':
    case 'queued':
    case 'retrying':
    case 'running':
      return false;
    case 'held':
      return true;
  }
};

/**
 * Collects the agents under a node that run at a moment, outermost first.
 */
const runningUnder = (tree: WorkTree, node: TreeNode, display: number): SkillVisit['agents'] =>
  node.children.flatMap(id => {
    const child = nodeAt(tree, id);
    if (child === undefined || child.started > display) {
      return [];
    }
    switch (child.kind) {
      case 'agent':
        return [
          ...((child.ended === null || child.ended > display) && !isHeld(child)
            ? [{ hollow: child.hollow, id: child.id, kind: agentKindOf(child.name) }]
            : []),
          ...runningUnder(tree, child, display),
        ];
      // A session started under a skill runs skills of its own, which are visits of their own.
      case 'session':
      case 'skill':
        return [];
      case 'step':
        return runningUnder(tree, child, display);
    }
  });

/**
 * Tells whether an implementer has started anywhere under a node by a moment.
 */
const launchedImplementer = (tree: WorkTree, node: TreeNode, display: number): boolean =>
  node.children.some(id => {
    const child = nodeAt(tree, id);
    return (
      child !== undefined &&
      child.started <= display &&
      (child.name === 'issue-implementer' || launchedImplementer(tree, child, display))
    );
  });

/**
 * Resolves every visit of a piece of work to a skill up to a moment, oldest first. An agent lives
 * in one skill, so what travels is the work: each visit names the skill the same work was in
 * before.
 */
export const skillVisits = (
  state: Pick<BoardState, 'agents' | 'tree'>,
  display: number,
): SkillVisit[] => {
  const rows = new Map(state.agents.map(agent => [agent.id, agent]));
  // An issue and the pull request it became are one piece of work.
  const issueOf = new Map(
    state.agents.flatMap(agent =>
      agent.pullRequest !== null && agent.issue !== null
        ? [[agent.pullRequest, agent.issue] as const]
        : [],
    ),
  );
  const nameOf = new Map(
    state.tree.developers.map(developer => [developer.login, developer.name.split(' ')[0] ?? '']),
  );

  const workOf = (label: string, developer: string): string => {
    const number = /#(\d+)/.exec(label)?.[1];
    if (number === undefined) {
      return developer;
    }
    const issue = issueOf.get(Number(number));
    return issue === undefined ? `#${number}` : `issue ${issue}`;
  };

  const found = Object.values(state.tree.nodes)
    .filter(node => node.started <= display)
    .flatMap((node): (Omit<SkillVisit, 'from' | 'latest'> & { work: string })[] => {
      const common = {
        arrived: node.started,
        developer: node.developer,
        ended: node.ended !== null && node.ended <= display ? node.ended : null,
        id: node.id,
      };
      switch (node.kind) {
        case 'session':
        case 'step':
          return [];
        case 'skill': {
          const skill = skillIdOf(node.name);
          /* An implementer is a visit to issues-implementing by itself, so the skill that launched
             it is not counted beside it. */
          if (
            skill === undefined ||
            (node.name === 'issues-implementing' && launchedImplementer(state.tree, node, display))
          ) {
            return [];
          }
          const label = node.label ?? '';
          return [
            {
              ...common,
              agents: runningUnder(state.tree, node, display).filter(
                agent => agent.kind !== 'implementer',
              ),
              label: /#\d+/.exec(label)?.[0] ?? nameOf.get(node.developer) ?? '',
              skill,
              work: workOf(label, node.developer),
            },
          ];
        }
        case 'agent':
          switch (agentKindOf(node.name)) {
            case 'implementer': {
              const issue = rows.get(node.id)?.issue ?? null;
              return [
                {
                  ...common,
                  agents:
                    common.ended === null && !isHeld(node)
                      ? [{ hollow: false, id: node.id, kind: 'implementer' }]
                      : [],
                  label: issue === null ? '' : `#${issue}`,
                  skill: 'issues-implementing',
                  work: issue === null ? node.developer : `issue ${issue}`,
                },
              ];
            }
            case 'resolver':
            case 'reviewer':
            case 'writer':
              return [];
          }
      }
    })
    .sort((a, b) => a.arrived - b.arrived);
  const last = new Map<string, SkillId>();
  const newest = new Map(found.map(visit => [visit.work, visit.id]));
  return found.map(({ work, ...visit }) => {
    const origin = SkillOrigin[visit.skill];
    // Work asked for in a conversation was picked from no backlog, so it comes from nowhere.
    const before = last.get(work) ?? (found.some(other => other.skill === origin) ? origin : null);
    last.set(work, visit.skill);
    return {
      ...visit,
      from: before === visit.skill ? null : before,
      latest: newest.get(work) === visit.id,
    };
  });
};
