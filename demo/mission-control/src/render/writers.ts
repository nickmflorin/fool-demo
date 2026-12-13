import type { Dossier } from '../activity.ts';
import type { CodeStage } from '../events.ts';
import type { AgentRow, BoardState } from '../state.ts';
import type { TreeNode } from '../tree.ts';
import type { Segment, Style } from './grid.ts';
import type { MarkedKind } from './marks.ts';

import { emptyDossier } from '../activity.ts';
import { lookup } from '../lookup.ts';

import { agentLabel, pullRequestOf } from './inspector.ts';
import { markedName } from './marks.ts';
import { developerName, KindVerb } from './theme.ts';
import { ancestry, glyphOf, shownName } from './tree.ts';

/**
 * Describes whoever wrote code, as the checks on it are told: an agent, or a developer's own
 * session where Claude writes the change itself.
 */
export interface Writer {
  developer: string;
  id: string;
  isOver: boolean;
  /**
   * The name it goes by, after the mark of what it is.
   */
  label: string;
  /**
   * The pull request its writes went out on, once they have.
   */
  pushedTo: null | number;
  /**
   * The instant its writes first reached each stage that its findings speak for.
   */
  reached: Dossier['reached'];
  /**
   * What it is, in a word.
   */
  role: string;
  /**
   * The name its tab carries.
   */
  tab: string;
  /**
   * How each stage its latest writes went through ended, where its log says so outright.
   */
  told: Partial<Record<CodeStage, 'clean' | 'failing'>>;
}

const agentWriter = (state: BoardState, agent: AgentRow): Writer => {
  const isOver = state.finished || agent.finished !== null;
  const label = agentLabel(agent, state.pullRequests);
  return {
    developer: agent.developer,
    id: agent.id,
    isOver,
    label,
    pushedTo: isOver ? pullRequestOf(agent, state.pullRequests) : null,
    reached: lookup(state.activity.dossiers, agent.id)?.reached ?? {},
    role: agent.type,
    /* The work it is on, then what it does there, so two agents on one pull request read apart. */
    tab: `${label.slice(2)} ${KindVerb[agent.kind]}`,
    told: {},
  };
};

/**
 * Returns the steps a node took since an instant, oldest first.
 */
const stepsSince = (state: BoardState, node: TreeNode, since: number): TreeNode[] =>
  node.children
    .flatMap(id => lookup(state.tree.nodes, id) ?? [])
    .filter(child => child.started >= since);

/**
 * Returns the name a node goes by as a writer and what it is. A session is its developer's.
 */
const nodeNames = (state: BoardState, node: TreeNode): { name: string; role: string } => {
  switch (node.kind) {
    case 'agent':
    case 'skill':
    case 'step':
      return { name: shownName(node), role: '' };
    case 'session':
      return { name: developerName(state, node.developer), role: 'the session itself' };
  }
};

/**
 * Returns how the stages ended for what a node last wrote, from its checks and its steps: an
 * earlier change's commit says nothing of the one being written, and a commit that landed
 * outweighs a check that failed before it.
 */
const toldOf = (
  steps: readonly TreeNode[],
  { checked }: Dossier,
  wrote: number,
): Writer['told'] => {
  const committed = steps.findLast(step => step.name.startsWith('committed'))?.started ?? -1;
  return {
    ...Object.fromEntries(
      Object.entries(checked)
        .filter(([, { display }]) => display >= wrote)
        .map(([stage, { failing }]) => [stage, failing.length > 0 ? 'failing' : 'clean']),
    ),
    ...(committed >= (checked.commit?.display ?? 0) ? { commit: 'clean' } : {}),
    ...(steps.some(step => step.name.startsWith('pushed')) ? { push: 'clean' } : {}),
  };
};

const nodeWriter = (state: BoardState, node: TreeNode, dossier: Dossier): Writer => {
  const wrote = Math.max(
    0,
    ...dossier.writes.map(write => write.writtenDisplay ?? write.heldDisplay ?? 0),
  );
  const steps = stepsSince(state, node, wrote);
  const branch = steps.flatMap(step => /^pushed (\S+)/.exec(step.name)?.[1] ?? []).at(-1);
  const { name, role } = nodeNames(state, node);
  return {
    developer: node.developer,
    id: node.id,
    isOver: state.finished || node.ended !== null,
    label: `${glyphOf(node)} ${name}`,
    pushedTo: Object.values(state.pullRequests).find(pull => pull.head === branch)?.number ?? null,
    // A session writes one change after another, so only the stages of every write stay reached.
    reached: {
      'after-write': dossier.reached['after-write'],
      'write-gate': dossier.reached['write-gate'],
    },
    role,
    tab: `${name} writes`,
    told: toldOf(steps, dossier, wrote),
  };
};

/**
 * Returns an agent or a session as the writer it is, whether or not it has written yet. A real
 * run's log names its agents and sessions only as nodes of the work tree.
 */
export const writerOf = (state: BoardState, id: string): undefined | Writer => {
  const agent = state.agents.find(entry => entry.id === id);
  if (agent !== undefined) {
    return agentWriter(state, agent);
  }
  const node = lookup(state.tree.nodes, id);
  return node === undefined
    ? undefined
    : nodeWriter(state, node, lookup(state.activity.dossiers, id) ?? emptyDossier());
};

/**
 * Returns everyone with code of their own in the run, a first write still held at the gate
 * included, the agents first.
 */
export const writersOf = (state: BoardState): Writer[] => {
  const atWork = new Set(
    Object.values(state.activity.guardrails.trails).flatMap(({ files }) =>
      files.map(({ by }) => by),
    ),
  );
  return [...new Set([...state.agents.map(({ id }) => id), ...Object.keys(state.tree.nodes)])]
    .filter(id => (lookup(state.activity.dossiers, id)?.writes.length ?? 0) > 0 || atWork.has(id))
    .flatMap(id => writerOf(state, id) ?? []);
};

/**
 * Defines the mark a writer goes by: a developer's own session is one, and everything else that
 * writes is an agent.
 */
const WriterKind = {
  agent: 'agent',
  session: 'session',
  skill: 'skill',
  step: 'agent',
} as const satisfies Record<TreeNode['kind'], MarkedKind>;

/**
 * Returns a writer by its own name, such as `planned-code-writer`, after its mark, with the issue
 * or pull request it works on.
 */
export const writerName = (
  state: BoardState,
  { id, label, role }: Writer,
  style: Style = {},
): Segment[] => {
  const node = lookup(state.tree.nodes, id);
  const work = [
    label,
    ...(node === undefined
      ? []
      : ancestry(state.tree, node)
          .map(above => `${above.label ?? ''} ${above.name}`)
          .reverse()),
  ].flatMap(text => /#\d+/.exec(text)?.[0] ?? []);
  return [
    ...markedName(
      node === undefined ? 'agent' : WriterKind[node.kind],
      role === '' ? label.slice(2) : role,
      style,
    ),
    { ...style, bold: false, text: work.length > 0 ? ` ${work[0]}` : '' },
  ];
};

/**
 * Returns whose work something is on: its agent's developer, else the pull request's author.
 */
export const ownerOf = (
  state: BoardState,
  { agentId, pullRequest }: { agentId: null | string; pullRequest: null | number },
): null | string =>
  (agentId === null ? undefined : lookup(state.tree.nodes, agentId)?.developer) ??
  (pullRequest === null ? undefined : lookup(state.pullRequests, pullRequest)?.author) ??
  null;
