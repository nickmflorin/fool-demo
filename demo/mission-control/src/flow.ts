import type { SkillId } from './skills.ts';
import type { BoardState } from './state.ts';
import type { TreeNode, WorkTree } from './tree.ts';

import { lookup } from './lookup.ts';
import { isBuilder, stageOf } from './skills.ts';

/**
 * Describes one piece of work in one skill: a pull request or an issue, whose it is, the agents on
 * it there, and the skill it came from.
 */
export interface SkillVisit {
  /**
   * The agents there now, one held at the write gate included, in the order they started.
   */
  agents: TreeNode[];
  arrived: number;
  arrivedLog: number;
  developer: string;
  ended: null | number;
  endedLog: null | number;
  from: null | SkillId;
  id: string;
  label: string;
  /**
   * Whether the work has gone to no other skill since.
   */
  latest: boolean;
  /**
   * Every agent and session the work started there, in the order they started.
   */
  launched: TreeNode[];
  skill: SkillId;
}

export const nodeAt = (tree: WorkTree, id: string): TreeNode | undefined => lookup(tree.nodes, id);

export const rootAt = (tree: WorkTree, login: string): string | undefined =>
  lookup(tree.roots, login);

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
 * Lists what a node launched for the stage it is at, in the order it started: its agents, theirs,
 * and those of a skill that is no stage of its own, such as the sweep that writes the doc blocks. A
 * session started there is listed itself, since what it runs are visits of its own.
 */
const launchedUnder = (tree: WorkTree, node: TreeNode, display: number): TreeNode[] =>
  node.children
    .flatMap(id => {
      const child = nodeAt(tree, id);
      return child === undefined || child.started > display ? [] : [child];
    })
    .flatMap(child => {
      switch (child.kind) {
        case 'agent':
          return [child, ...launchedUnder(tree, child, display)];
        case 'session':
          return [child];
        case 'skill':
          return stageOf(child.name) === undefined ? launchedUnder(tree, child, display) : [];
        case 'step':
          return [];
      }
    });

const isAgent = ({ kind }: TreeNode): boolean => {
  switch (kind) {
    case 'agent':
      return true;
    case 'session':
    case 'skill':
    case 'step':
      return false;
  }
};

const presentAt = (nodes: readonly TreeNode[], display: number): TreeNode[] =>
  nodes.filter(node => isAgent(node) && (node.ended === null || node.ended > display));

type Visit = Omit<SkillVisit, 'from' | 'latest'> & { work: string };

/**
 * Describes when something started or ended, by the viewer's clock and the log's.
 */
interface Instant {
  display: number;
  log: number;
}

/**
 * Returns the end of a node as far as a moment knows of it.
 */
const endOf = ({ ended, endedLog }: TreeNode, display: number): Instant | null =>
  ended === null || endedLog === null || ended > display ? null : { display: ended, log: endedLog };

/**
 * Returns when the writing under a node was done: the push or the pull request skill that came
 * first after it began, or the node's own end.
 */
const writtenAt = (
  tree: WorkTree,
  node: TreeNode,
  began: number,
  display: number,
): Instant | null =>
  node.children
    .flatMap(id => nodeAt(tree, id) ?? [])
    .filter(
      ({ name, started }) =>
        started > began &&
        started <= display &&
        (name.startsWith('pushed') || name.startsWith('pr-')),
    )
    .map(({ started, startedLog }): Instant => ({ display: started, log: startedLog }))
    .at(0) ?? endOf(node, display);

/**
 * Resolves every visit of a piece of work to a skill up to a moment, oldest first. An agent lives
 * in one skill, so what travels is the work: each visit names the skill the same work was in
 * before.
 */
export const skillVisits = (
  { pullRequests, tree }: Pick<BoardState, 'pullRequests' | 'tree'>,
  display: number,
): SkillVisit[] => {
  // An issue and the pull request it became are one piece of work.
  const issueOf = new Map(
    Object.entries(pullRequests).flatMap(([number, { issue }]) =>
      issue === null ? [] : [[Number(number), issue] as const],
    ),
  );
  const nameOf = new Map(
    tree.developers.map(developer => [developer.login, developer.name.split(' ')[0] ?? '']),
  );

  const about = (node: TreeNode, words: readonly (null | string)[]) => {
    const label = words.flatMap(text => /#\d+/.exec(text ?? '')?.[0] ?? []).at(0);
    const number = Number(label?.slice(1));
    return {
      developer: node.developer,
      label: label ?? nameOf.get(node.developer) ?? '',
      work: label === undefined ? node.developer : `issue ${issueOf.get(number) ?? number}`,
    };
  };

  const visitOf = (node: TreeNode): Visit[] => {
    const launched = isAgent(node) ? [] : launchedUnder(tree, node, display);
    // What a pull request's own skills write is that stage's work, whichever agent they launch.
    const first = node.name.startsWith('pr-')
      ? undefined
      : launched.find(({ name }) => isBuilder(name));
    const skill = isAgent(node) ? undefined : stageOf(node.name);
    const written = first === undefined ? null : writtenAt(tree, node, first.started, display);
    const ended =
      first === undefined
        ? endOf(node, display)
        : { display: first.started, log: first.startedLog };
    return [
      ...(skill === undefined
        ? []
        : [
            {
              ...about(node, [node.label]),
              agents: first === undefined ? presentAt(launched, display) : [],
              arrived: node.started,
              arrivedLog: node.startedLog,
              ended: ended?.display ?? null,
              endedLog: ended?.log ?? null,
              id: node.id,
              launched: first === undefined ? launched : [],
              skill,
            },
          ]),
      ...(first === undefined
        ? []
        : [
            {
              ...about(node, [first.label, node.name, node.label]),
              agents: written === null ? presentAt(launched, display) : [],
              arrived: first.started,
              arrivedLog: first.startedLog,
              ended: written?.display ?? null,
              endedLog: written?.log ?? null,
              id: `${node.id}:implementation`,
              launched,
              skill: 'implementation' as const,
            },
          ]),
    ];
  };

  const found = Object.values(tree.nodes)
    .filter(node => node.started <= display)
    .flatMap(visitOf)
    .sort((a, b) => a.arrived - b.arrived);
  const last = new Map<string, SkillId>();
  const newest = new Map(found.map(visit => [visit.work, visit.id]));
  return found.map(({ work, ...visit }) => {
    const before = last.get(work) ?? null;
    last.set(work, visit.skill);
    return {
      ...visit,
      from: before === visit.skill ? null : before,
      latest: newest.get(work) === visit.id,
    };
  });
};
