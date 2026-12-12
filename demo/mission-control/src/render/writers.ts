import type { Dossier } from '../activity.ts';
import type { CodeStage } from '../events.ts';
import type { AgentRow, BoardState } from '../state.ts';
import type { TreeNode } from '../tree.ts';

import { lookup } from '../lookup.ts';

import { agentLabel, pullRequestOf } from './inspector.ts';
import { developerName, KindVerb } from './theme.ts';
import { glyphOf, shownName } from './tree.ts';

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
   * The stages its own steps say its latest writes went through.
   */
  passed: Partial<Record<CodeStage, 'clean'>>;
  /**
   * The pull request its writes went out on, once they have.
   */
  pushedTo: null | number;
  /**
   * What it is, in a word.
   */
  role: string;
  /**
   * The name its tab carries.
   */
  tab: string;
}

const agentWriter = (state: BoardState, agent: AgentRow): Writer => {
  const isOver = state.finished || agent.finished !== null;
  const label = agentLabel(agent, state.pullRequests);
  return {
    developer: agent.developer,
    id: agent.id,
    isOver,
    label,
    passed: {},
    pushedTo: isOver ? pullRequestOf(agent, state.pullRequests) : null,
    role: agent.type,
    /* The work it is on, then what it does there, so two agents on one pull request read apart. */
    tab: `${label.slice(2)} ${KindVerb[agent.kind]}`,
  };
};

/**
 * Returns the steps a node took since it last wrote, newest last: an earlier change's commit says
 * nothing of the one being written.
 */
const stepsSinceWriting = (state: BoardState, node: TreeNode, { writes }: Dossier): TreeNode[] => {
  const wrote = Math.max(...writes.map(write => write.writtenDisplay ?? write.heldDisplay ?? 0));
  return node.children
    .flatMap(id => lookup(state.tree.nodes, id) ?? [])
    .filter(child => child.started >= wrote);
};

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
      return { name: developerName(state, node.developer), role: 'orchestrator' };
  }
};

const nodeWriter = (state: BoardState, node: TreeNode, dossier: Dossier): Writer => {
  const steps = stepsSinceWriting(state, node, dossier);
  const branch = steps.flatMap(step => /^pushed (\S+)/.exec(step.name)?.[1] ?? []).at(-1);
  const { name, role } = nodeNames(state, node);
  return {
    developer: node.developer,
    id: node.id,
    isOver: state.finished || node.ended !== null,
    label: `${glyphOf(node)} ${name}`,
    passed: {
      ...(steps.some(step => step.name.startsWith('committed')) ? { commit: 'clean' } : {}),
      ...(branch === undefined ? {} : { push: 'clean' }),
    },
    pushedTo: Object.values(state.pullRequests).find(pull => pull.head === branch)?.number ?? null,
    role,
    tab: `${name} writes`,
  };
};

/**
 * Returns everyone who wrote code in the run, the agents first. A real run's log names its agents
 * and sessions only as nodes of the work tree.
 */
export const writersOf = (state: BoardState): Writer[] => {
  const { dossiers } = state.activity;
  const known = new Set(state.agents.map(agent => agent.id));
  return [
    ...state.agents
      .filter(agent => (lookup(dossiers, agent.id)?.writes.length ?? 0) > 0)
      .map(agent => agentWriter(state, agent)),
    ...Object.values(state.tree.nodes).flatMap(node => {
      const dossier = lookup(dossiers, node.id);
      return dossier === undefined || dossier.writes.length === 0 || known.has(node.id)
        ? []
        : [nodeWriter(state, node, dossier)];
    }),
  ];
};
