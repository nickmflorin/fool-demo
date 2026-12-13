import type { NodeState } from './events.ts';
import type { AgentRow } from './state.ts';
import type { ShownState, TreeNode, WorkTree } from './tree.ts';

import { nodeAt } from './flow.ts';
import { isBuilder } from './skills.ts';
import { plainStep, plural } from './words.ts';

/**
 * Describes one stage of a piece of work: what happens there, where it stands, and what it did.
 */
export interface WorkStage {
  id: string;
  /**
   * What the stage did so far, oldest first.
   */
  lines: { state: ShownState; text: string }[];
  /**
   * What the stage is for, shown until it has done something.
   */
  purpose: string;
  state: ShownState;
  title: string;
}

/**
 * Defines the kinds of work the flowchart can draw.
 */
export type FlowKind = 'ci' | 'merge' | 'rebase' | 'review' | 'write';

/**
 * Resolves the kind of work a node carries out, or null where it only holds other work.
 */
export const flowKindOf = (node: TreeNode): FlowKind | null => {
  if (node.name === 'pr-reviewer') {
    return 'review';
  }
  if (isBuilder(node.name) || node.name === 'code-fixer') {
    return 'write';
  }
  if (node.name === 'pr-rebasing') {
    return 'rebase';
  }
  if (node.name === 'pr-merging') {
    return 'merge';
  }
  return node.name === 'pr-fixing-ci' || node.name === 'pr-watching-ci' ? 'ci' : null;
};

const childrenOf = (tree: WorkTree, node: TreeNode, display: number): TreeNode[] =>
  node.children.flatMap(id => {
    const child = nodeAt(tree, id);
    return child !== undefined && child.started <= display ? [child] : [];
  });

interface StageSpec {
  id: string;
  lines: WorkStage['lines'];
  purpose: string;
  /**
   * Whether the work has got as far as this stage.
   */
  reached: boolean;
  title: string;
}

const EndedState = {
  done: 'done',
  failed: 'failed',
  held: 'done',
  queued: 'done',
  retrying: 'done',
  running: 'done',
} as const satisfies Record<NodeState, ShownState>;

const CurrentState = {
  done: 'running',
  failed: 'running',
  held: 'held',
  queued: 'running',
  retrying: 'running',
  running: 'running',
} as const satisfies Record<NodeState, ShownState>;

const healedState = (state: NodeState, healed: boolean): NodeState => {
  switch (state) {
    case 'done':
    case 'held':
    case 'queued':
    case 'retrying':
    case 'running':
      return state;
    case 'failed':
      return healed ? 'done' : 'failed';
  }
};

const quietReach = (state: NodeState, written: boolean): number => {
  switch (state) {
    case 'done':
    case 'failed':
    case 'queued':
    case 'retrying':
    case 'running':
      return written ? 2 : 0;
    case 'held':
      return 1;
  }
};

const lineText = (child: TreeNode): string => {
  switch (child.kind) {
    case 'agent':
    case 'session':
    case 'skill':
      return `${child.name} ${child.summary ?? 'at work'}`;
    case 'step':
      return plainStep(child.name);
  }
};

/**
 * Gives each stage its state: those before the furthest one reached are done, the furthest is
 * under way until the node ends, and those after it wait.
 */
const settled = (specs: readonly StageSpec[], node: TreeNode, current: number): WorkStage[] => {
  const furthest = specs.findLastIndex(spec => spec.reached);
  return specs.map(({ reached, ...spec }, index): WorkStage => {
    // Work that ended went through every stage before its last one, with nothing to say of some.
    if (node.ended !== null) {
      return { ...spec, state: index <= furthest ? EndedState[node.state] : 'idle' };
    }
    if (index === current) {
      return { ...spec, state: CurrentState[node.state] };
    }
    return { ...spec, state: index < current ? 'done' : 'queued' };
  });
};

/**
 * Returns a failed check's line, done once anything after it passed.
 */
const checkLines = (steps: readonly TreeNode[]): WorkStage['lines'] =>
  steps.map((step, index) => ({
    state: healedState(
      step.state,
      steps.slice(index + 1).some(later => later.state === 'done'),
    ),
    text: plainStep(step.name).replace(/^fixed by the /, 'fixed by '),
  }));

/**
 * Builds the stages of an agent that writes code: what it read, the rules it was held for, the
 * files it wrote, and the checks at its stop, its commit and its push.
 */
const writeStages = (
  tree: WorkTree,
  node: TreeNode,
  agent: AgentRow | undefined,
  display: number,
): WorkStage[] => {
  const steps = childrenOf(tree, node, display).filter(child => child.kind === 'step');
  const named = (pattern: RegExp): TreeNode[] => steps.filter(step => pattern.test(step.name));
  const gates = named(/^(?:released|write held)/);
  const stops = named(/ at stop|by the (?:agent|autofix)/);
  const commits = named(/^commit| at commit/);
  const pushes = named(/^push| at push/);
  const doing = agent?.progress?.state ?? '';
  const writing = /^writing (.+)/.exec(doing)?.[1];
  const wrote = [
    ...new Set([
      ...gates.flatMap(step => /^released: (.+)/.exec(step.name)?.[1] ?? []),
      ...(writing === undefined ? [] : [writing]),
    ]),
  ];
  const isFixer = node.name === 'code-fixer';
  const furthest =
    pushes.length > 0
      ? 5
      : commits.length > 0
        ? 4
        : stops.length > 0 || doing === 'running the checks'
          ? 3
          : quietReach(node.state, wrote.length > 0);
  return settled(
    [
      {
        id: 'read',
        lines: [],
        purpose: isFixer ? 'what the review or CI said' : 'the issue and the code it touches',
        reached: true,
        title: isFixer ? 'read the problem' : 'read the issue',
      },
      {
        id: 'gate',
        lines: gates.map(step => ({
          state: step.state,
          text: step.name
            .replace(/^released: (.+)/, '$1')
            .replace(/^write held: (\S+) touches (.+) → read (.+)/, '$1: reads $3 on $2'),
        })),
        purpose: 'a write waits for its rules',
        reached: gates.length > 0,
        title: 'read the rules',
      },
      {
        id: 'write',
        lines: [
          ...wrote.map(file => ({
            state: file === writing && furthest <= 2 ? ('running' as const) : ('done' as const),
            text: file,
          })),
          ...(named(/after-write|by the formatter/).length > 0
            ? [
                {
                  state: 'done' as const,
                  text: `Prettier fixed ${plural(named(/by the formatter/).length, 'file')}`,
                },
              ]
            : []),
        ],
        purpose: isFixer ? 'the fix' : 'the code and its tests',
        reached: furthest >= 2,
        title: 'write the code',
      },
      {
        id: 'stop',
        lines: checkLines(stops),
        purpose: 'lint and spelling, at every stop',
        reached: furthest >= 3,
        title: 'check the work',
      },
      {
        id: 'commit',
        lines: checkLines(commits),
        purpose: 'format, lint, spelling, docs',
        reached: furthest >= 4,
        title: 'commit',
      },
      {
        id: 'push',
        lines: checkLines(pushes),
        purpose: isFixer ? 'typecheck, then push the fix' : 'typecheck, then open the PR',
        reached: furthest >= 5,
        title: isFixer ? 'push' : 'push, open the PR',
      },
    ],
    node,
    furthest,
  );
};

/**
 * Builds the stages of a skill that works through steps of its own, each stage the steps or the
 * child whose name its pattern matches.
 */
const skillStages = (
  tree: WorkTree,
  node: TreeNode,
  display: number,
  specs: readonly { id: string; match: RegExp; purpose: string; title: string }[],
): WorkStage[] => {
  const stages = specs.map(({ match, ...spec }): StageSpec => {
    const own = childrenOf(tree, node, display).filter(child => match.test(child.name));
    return {
      ...spec,
      lines: own.map(child => ({
        state: healedState(child.state, node.ended !== null),
        text: lineText(child),
      })),
      reached: own.length > 0,
    };
  });
  const furthest = stages.reduce((last, stage, index) => (stage.reached ? index : last), 0);
  const settledThere =
    (stages[furthest]?.lines.every(line => line.state === 'done') ?? false) &&
    stages[furthest]?.reached === true;
  return settled(stages, node, Math.min(stages.length - 1, furthest + (settledThere ? 1 : 0)));
};

const RebaseStages = [
  {
    id: 'resolve',
    match: /^conflict-resolver/,
    purpose: 'where both sides changed a line',
    title: 'resolve conflicts',
  },
  {
    id: 'rebase',
    match: /^rebase/,
    purpose: 'onto the newest base',
    title: 'rebase',
  },
  { id: 'push', match: /push/, purpose: 'the rewritten branch', title: 'push' },
];

const CiStages = [
  {
    id: 'read',
    match: /^reads the failing/,
    purpose: 'which check failed, and why',
    title: 'read the failure',
  },
  { id: 'fix', match: /^code-fixer/, purpose: 'an agent writes the fix', title: 'fix it' },
  {
    id: 'watch',
    match: /^(?:pr-watching-ci|the new run)/,
    purpose: 'until every check passes',
    title: 'watch CI run again',
  },
];

const MergeStages = [
  {
    id: 'gate',
    match: /^merge gate/,
    purpose: 'CI green, approved, no conflict',
    title: 'merge gate',
  },
  { id: 'merge', match: /^squash/, purpose: 'one commit onto main', title: 'merge' },
];

/**
 * Resolves the stages of a node's work, in the order it goes through them. A review has none: it
 * fans out instead.
 */
export const stagesOf = (
  tree: WorkTree,
  node: TreeNode,
  agent: AgentRow | undefined,
  display: number,
): WorkStage[] => {
  switch (flowKindOf(node)) {
    case 'ci':
      return skillStages(tree, node, display, CiStages);
    case 'merge':
      return skillStages(tree, node, display, MergeStages);
    case null:
    case 'review':
      return [];
    case 'rebase':
      return skillStages(tree, node, display, RebaseStages);
    case 'write':
      return writeStages(tree, node, agent, display);
  }
};

/**
 * Returns the path every change takes, drawn while a developer has nothing running yet, so the
 * chart says what is about to happen rather than sitting empty. Real agents are told to review with
 * one reader, where a simulated run sends six.
 */
export const pathAhead = (isLive: boolean): WorkStage[] =>
  [
    {
      id: 'write',
      purpose: 'an agent picks up an issue and writes the code and its tests',
      title: 'write the code',
    },
    {
      id: 'check',
      purpose: 'its rules, lint, spelling and types, before the pull request opens',
      title: 'check the work',
    },
    {
      id: 'review',
      purpose: isLive
        ? 'a reviewer reads the change and comments on the lines to fix'
        : 'six reviewers read it at once, and each serious finding is challenged',
      title: 'review it',
    },
    {
      id: 'answer',
      purpose: 'an agent fixes each comment or says why not',
      title: 'answer the review',
    },
    {
      id: 'ci',
      purpose: 'an agent fixes a run that fails and resolves a conflict with main',
      title: 'pass the tests',
    },
    {
      id: 'merge',
      purpose: 'once it is approved, green and free of conflicts',
      title: 'merge',
    },
  ].map(stage => ({ ...stage, lines: [], state: 'queued' as const }));
