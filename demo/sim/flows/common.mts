import type { CheckName, FindingTool } from '../../mission-control/src/events.ts';
import type { FindingShape, Rule } from '../catalogue.mts';
import type { Model } from '../events.mts';
import type { Process, Wait } from '../scheduler.mts';
import type { PrState, Sim } from '../state.mts';
import type { DeveloperId } from '../types.mts';

import { PlantedLintDefects, RuleBook, WriteFindings } from '../catalogue.mts';
import { wait } from '../scheduler.mts';

import { startCi } from './ci.mts';

const EffortOf = new Map(
  Object.entries({
    'code-fixer': 'medium',
    'conflict-resolver': 'low',
    'planned-code-writer': 'medium',
    'pr-finding-refuter': 'low',
    'pr-lens-reviewer': 'medium',
    'pr-reviewer': 'medium',
    'pr-rule-reviewer': 'medium',
    'prose-writer': 'medium',
    'test-writer': 'medium',
  } as const satisfies Record<string, 'high' | 'low' | 'medium'>),
);

export interface AgentOptions {
  description: string;
  developer: DeveloperId;
  issue: null | number;
  label?: string;
  model: Model;
  parent: string;
  pr: null | number;
  skill: string;
  station: 'ci' | 'draft' | 'fix' | 'implement' | 'issues' | 'merged' | 'rebase' | 'review';
  type: string;
}

/**
 * Runs `body` as an agent: a node in the tree and the agent events Mission Control's panels read.
 * The body returns the summary the node ends with.
 */
export function* agent(
  sim: Sim,
  options: AgentOptions,
  body: (id: string) => Generator<ReturnType<typeof wait> | { until: () => boolean }, string, void>,
): Process {
  const id = sim.startNode({
    developer: options.developer,
    kind: 'agent',
    ...(options.label === undefined ? {} : { label: options.label }),
    model: options.model,
    name: options.type,
    parent: options.parent,
  });
  const started = sim.now;
  sim.emit('hook', {
    agentId: id,
    agentType: options.type,
    description: options.description,
    developer: options.developer,
    effort: EffortOf.get(options.type) ?? 'medium',
    issue: options.issue,
    kind: 'agent.launched',
    model: options.model,
    pullRequest: options.pr,
    skill: options.skill,
  });
  sim.emit('hook', {
    agentId: id,
    issue: options.issue,
    kind: 'agent.moved',
    pullRequest: options.pr,
    skill: options.skill,
    station: options.station,
  });
  sim.nodeState(id, 'running');
  const summary = yield* body(id);
  sim.endNode(id, 'done', summary);
  sim.emit('hook', {
    agentId: id,
    kind: 'agent.finished',
    status: 'completed',
    tokensRead: null,
    wallSeconds: Math.round(sim.now - started),
  });
}

/**
 * Returns a count with its noun, plural where it is not one.
 */
export const counted = (count: number, noun: string): string =>
  `${String(count)} ${noun}${count === 1 ? '' : 's'}`;

const CountWords = ['no', 'one', 'two', 'three', 'four', 'five', 'six'] as const;

/**
 * Returns a small count as a word, as a sentence says it.
 */
export const spelled = (count: number): string => CountWords[count] ?? String(count);

export const say = (sim: Sim, agentId: string, text: string): void => {
  sim.emit('hook', { agentId, kind: 'agent.said', text: text.slice(0, 120) });
};

export const progress = (
  sim: Sim,
  agentId: string,
  state: string,
  step: number,
  steps: number,
): void => {
  sim.emit('hook', { agentId, kind: 'agent.progress', state, step, steps });
};

/**
 * Picks `count` rules of a topic, never one this node has already read under it.
 */
const rulesOf = (sim: Sim, nodeId: string, topic: string, count: number): Rule[] => {
  const book = RuleBook[topic] ?? [];
  const already = sim.topicsOf(nodeId)[topic] ?? 0;
  const available = Math.max(0, Math.min(count, book.length - already));
  return Array.from({ length: available }, (_, index) => book[(already + index) % book.length]);
};

export function* readRules(
  sim: Sim,
  agentId: string,
  topic: string,
  count: number,
): Generator<ReturnType<typeof wait>, Rule[], void> {
  const rules = rulesOf(sim, agentId, topic, count);
  for (const rule of rules) {
    sim.emit('hook', { agentId, kind: 'rule.read', rule: rule.id, title: rule.title });
    sim.nodeRules(agentId, rule.topic);
    yield wait(sim.rng.around(sim.pace.ruleRead));
  }
  return rules;
}

const ToolCheck = {
  cspell: 'spelling',
  eslint: 'lint',
  jsdoc: 'lint',
  prettier: 'format',
  rules: 'rules',
  tests: 'tests',
  typescript: 'types',
  validators: 'lint',
} as const satisfies Record<FindingTool, CheckName>;

const ProblemNounOf = {
  ci: 'problem',
  format: 'problem',
  lint: 'problem',
  rules: 'problem',
  spelling: 'unknown word',
  tests: 'problem',
  types: 'problem',
} as const satisfies Record<CheckName, string>;

const PaceOfFixer = {
  agent: 'fix',
  autofix: 'check',
  formatter: 'check',
} as const satisfies Record<(typeof WriteFindings)[number]['by'], 'check' | 'fix'>;

/**
 * Defines whether a problem holds the turn: one a tool repairs by itself does not.
 */
const HoldsTurn = {
  agent: true,
  autofix: false,
  formatter: false,
} as const satisfies Record<(typeof WriteFindings)[number]['by'], boolean>;

/**
 * Describes a problem a check has raised and nothing has repaired yet.
 */
interface Raised {
  file: string;
  id: string;
  marks: { defect?: string; injected?: boolean };
  shape: FindingShape;
}

/**
 * Raises one problem a check found, at the stage the check runs.
 */
const raise = (
  sim: Sim,
  agentId: string,
  pr: null | number,
  file: string,
  shape: FindingShape,
  plant = false,
): Raised => {
  const id = sim.nextId('f');
  const injected = shape.defect !== undefined && (plant || sim.rng.chance(0.35));
  const marks = injected && shape.defect !== undefined ? { defect: shape.defect, injected } : {};
  const check = ToolCheck[shape.tool];
  sim.emit('hook', {
    agentId,
    check,
    file,
    kind: 'check.run',
    pullRequest: pr,
    stage: shape.stage,
    state: 'started',
  });
  sim.emit('hook', {
    agentId,
    file,
    id,
    kind: 'finding.raised',
    line: sim.rng.int(4, 60),
    message: shape.message,
    rule: shape.rule,
    severity: 'error',
    stage: shape.stage,
    tool: shape.tool,
    ...marks,
  });
  sim.emit('hook', {
    agentId,
    check,
    detail: `1 ${ProblemNounOf[check]} in ${baseName(file)}`,
    file,
    kind: 'check.run',
    pullRequest: pr,
    stage: shape.stage,
    state: 'failed',
  });
  sim.nodeStep(agentId, 'check', `${shape.tool} at ${shape.stage}: ${shape.message}`, 'failed');
  return { file, id, marks, shape };
};

type Repair = (shape: FindingShape, file: string) => Process;

/**
 * Repairs a problem that was raised: whoever its shape names does, or what is given in their place.
 */
function* settle(
  sim: Sim,
  agentId: string,
  pr: null | number,
  { file, id, marks, shape }: Raised,
  repair: null | Repair = null,
): Process {
  if (repair !== null && HoldsTurn[shape.by]) {
    yield* repair(shape, file);
  } else {
    yield wait(sim.rng.around(sim.pace[PaceOfFixer[shape.by]]));
  }
  sim.emit('hook', {
    agentId,
    by: shape.by,
    id,
    kind: 'finding.fixed',
    stage: shape.stage,
    ...marks,
  });
  sim.emit('hook', {
    agentId,
    check: ToolCheck[shape.tool],
    file,
    kind: 'check.run',
    pullRequest: pr,
    stage: shape.stage,
    state: 'passed',
  });
  sim.nodeStep(agentId, 'check', `fixed by the ${shape.by}: ${baseName(file)}`, 'done');
}

/**
 * Raises one problem a check found, and has it repaired.
 */
export function* finding(
  sim: Sim,
  agentId: string,
  pr: null | number,
  file: string,
  shape: FindingShape,
): Process {
  yield* settle(sim, agentId, pr, raise(sim, agentId, pr, file, shape));
}

export const baseName = (path: string): string => path.split('/').pop() ?? path;

/**
 * Names what an agent works on: the issue or pull request, then the file, and how many more.
 */
export const labelOf = (of: string, files: readonly string[]): string =>
  [
    of,
    ...files.slice(0, 1).map(baseName),
    ...(files.length > 1 ? [`+${String(files.length - 1)}`] : []),
  ].join(' ');

/**
 * Writes one file. The first write to a file whose rules are unread is held by the write gate
 * until the agent reads them; Prettier then formats the file just written.
 */
export function* writeFile(
  sim: Sim,
  agentId: string,
  pr: null | number,
  file: string,
  options: {
    /**
     * A few of the lines it changes, where what it is written for says which.
     */
    change?: readonly string[] | undefined;
    gate: null | string;
    pace?: 'codeWrite' | 'fix';
    tool: 'Edit' | 'Write';
  },
): Generator<ReturnType<typeof wait>, number, void> {
  const lines = sim.rng.int(18, 140);
  if (options.gate !== null) {
    const preview = rulesOf(sim, agentId, options.gate, 2);
    sim.emit('hook', {
      agentId,
      file,
      kind: 'code.written',
      lines,
      stage: 'held',
      tool: options.tool,
    });
    const { cards, ...hold } = sim.guards.hold(file, preview);
    sim.emit('hook', { agentId, file, kind: 'gate.held', ...hold });
    sim.guards.advises(agentId, file);
    sim.emit('hook', {
      agentId,
      check: 'rules',
      file,
      kind: 'check.run',
      pullRequest: pr,
      stage: 'write-gate',
      state: 'started',
    });
    sim.nodeState(agentId, 'held', `write gate · ${counted(hold.rules.length, 'rule')}`);
    sim.nodeStep(
      agentId,
      'gate',
      `write held: ${baseName(file)} touches ${options.gate.toLowerCase()} → ` +
        `read ${String(preview.length)} rules`,
      'held',
    );
    yield* readRules(sim, agentId, options.gate, preview.length);
    sim.emit('hook', {
      agentId,
      cards,
      file,
      id: hold.id,
      kind: 'gate.released',
      reads: preview.length,
    });
    sim.emit('hook', {
      agentId,
      check: 'rules',
      file,
      kind: 'check.run',
      pullRequest: pr,
      stage: 'write-gate',
      state: 'passed',
    });
    sim.nodeStep(agentId, 'gate', `released: ${baseName(file)}`, 'done');
    sim.nodeState(agentId, 'running');
    sim.guards.defersProse(agentId, file);
  }
  sim.emit('hook', { agentId, kind: 'agent.activity', target: file, tool: options.tool });
  yield wait(sim.rng.around(sim.pace[options.pace ?? 'codeWrite']));
  sim.emit('hook', {
    agentId,
    file,
    kind: 'code.written',
    lines,
    stage: 'written',
    tool: options.tool,
    ...sim.guards.written(agentId, pr, file, {
      change: options.change,
      lines,
      tool: options.tool,
    }),
  });
  return lines;
}

/**
 * Runs the checks of the end of a turn over the files written, ESLint and CSpell, with the
 * problems each finds fixed at that stage. Where `plant` is set, the first is a planted ESLint
 * finding.
 */
export function* stopChecks(
  sim: Sim,
  agentId: string,
  pr: null | number,
  files: readonly string[],
  problems: number,
  options: {
    plant?: boolean;
    /**
     * What fixes a problem the tools leave, where the agent does not do it itself.
     */
    repair?: Repair;
    scope?: 'agent' | 'turn';
  } = {},
): Generator<Wait, number, void> {
  const shuffled = sim.rng.shuffled(WriteFindings.filter(shape => shape.stage === 'stop'));
  const planted = shuffled.find(shape => PlantedLintDefects.includes(shape.defect ?? ''));
  const shapes =
    options.plant === true && planted !== undefined
      ? [planted, ...shuffled.filter(shape => shape !== planted)]
      : shuffled;
  const found = Array.from({ length: problems }, (_, index) => ({
    file: files.at(index % files.length),
    isPlanted: index === 0 && options.plant === true,
    shape: shapes.at(index % shapes.length),
  })).flatMap(({ file, isPlanted, shape }) =>
    file === undefined || shape === undefined ? [] : [{ file, isPlanted, shape }],
  );

  const raiseAll = (areHeld: boolean): Raised[] =>
    found
      .filter(({ shape }) => HoldsTurn[shape.by] === areHeld)
      .map(({ file, isPlanted, shape }) => raise(sim, agentId, pr, file, shape, isPlanted));

  sim.guards.stopping(agentId, options.scope);
  // What the tools repair by themselves is gone before the rest holds the turn, all of it at once.
  for (const raised of raiseAll(false)) {
    yield* settle(sim, agentId, pr, raised);
  }
  sim.guards.stopHeld(
    agentId,
    found.filter(({ shape }) => HoldsTurn[shape.by]).length,
    options.scope,
  );
  for (const raised of raiseAll(true)) {
    yield* settle(sim, agentId, pr, raised, options.repair);
  }
  for (const check of ['lint', 'spelling'] as const) {
    sim.emit('hook', {
      agentId,
      check,
      kind: 'check.run',
      pullRequest: pr,
      stage: 'stop',
      state: 'started',
    });
    yield wait(sim.rng.around(sim.pace.check / 2));
    sim.emit('hook', {
      agentId,
      check,
      kind: 'check.run',
      pullRequest: pr,
      stage: 'stop',
      state: 'passed',
    });
  }
  sim.guards.stopped(agentId, options.scope);
  return found.length;
}

/**
 * Runs the typecheck a push waits on, which finds the type error a turn's checks never run.
 */
export function* pushChecks(
  sim: Sim,
  agentId: string,
  pr: null | number,
  files: readonly string[],
  problem: boolean,
): Generator<Wait, 0 | 1, void> {
  const shape = WriteFindings.find(entry => entry.stage === 'push');
  const file = files.find(entry => !entry.includes('/tests/')) ?? files.at(0);
  if (problem && shape !== undefined && file !== undefined) {
    sim.nodeStep(agentId, 'check', 'push held: the typecheck failed', 'failed');
    yield* finding(sim, agentId, pr, file, shape);
    return 1;
  }
  sim.emit('hook', {
    agentId,
    check: 'types',
    kind: 'check.run',
    pullRequest: pr,
    stage: 'push',
    state: 'started',
  });
  yield wait(sim.rng.around(sim.pace.check));
  sim.emit('hook', {
    agentId,
    check: 'types',
    kind: 'check.run',
    pullRequest: pr,
    stage: 'push',
    state: 'passed',
  });
  return 0;
}

/**
 * Commits the work: the commit hook runs the checks again and may refuse once.
 */
export function* commit(
  sim: Sim,
  agentId: string,
  pr: null | number,
  files: readonly string[],
  refuse: boolean,
): Generator<Wait, number, void> {
  const shape = WriteFindings.find(entry => entry.stage === 'commit');
  const file = files.find(entry => entry.includes('/tests/')) ?? files.at(0);
  const isRefused = refuse && shape !== undefined && file !== undefined;
  yield* sim.guards.commit(
    agentId,
    pr,
    [...new Set(files)],
    isRefused
      ? function* refusal() {
          sim.nodeStep(agentId, 'check', 'commit refused by the commit hook', 'failed');
          yield* finding(sim, agentId, pr, file, shape);
        }
      : null,
  );
  sim.nodeStep(agentId, 'check', 'committed: format, lint, spelling and JSDoc pass', 'done');
  return isRefused ? 1 : 0;
}

/**
 * Pushes a new head to a pull request's branch, and starts CI where its base is `main`. A draft
 * gets no CI.
 */
export function* push(
  sim: Sim,
  nodeId: string,
  pr: PrState,
  text: string,
  options: { force?: boolean; session?: string } = {},
): Generator<ReturnType<typeof wait>, string, void> {
  yield wait(sim.rng.around(sim.pace.gitOp));
  const sha = sim.rng.sha();
  pr.head = sim.guards.takeCommit(nodeId) ?? sha;
  sim.nodeStep(
    nodeId,
    'push',
    `${options.force === true ? 'force-pushed' : 'pushed'} ${pr.head}: ${text}`,
  );
  sim.emit('ledger', {
    branch: pr.branch,
    detail: { sha: pr.head },
    event: 'pushed',
    kind: 'ledger',
    session: options.session ?? nodeId,
  });
  if (!pr.draft && sim.baseOf(pr) === 'main') {
    startCi(sim, pr);
  } else {
    pr.checks = 'none';
  }
  sim.emitPr(pr);
  return pr.head;
}
