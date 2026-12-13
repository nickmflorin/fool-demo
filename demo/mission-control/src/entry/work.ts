import type { CodeStage, FindingTool, NodeStepKind, RunEvent } from '../events.ts';

export type CallState = 'done' | 'failed' | 'running';

/**
 * Defines who settled a finding: the agent it was handed to, or a tool by itself.
 */
export type FixedBy = Extract<RunEvent, { kind: 'finding.fixed' }>['by'];

export interface HeldRule {
  id: string;
  isRead: boolean;
  title: string;
}

/**
 * Defines one thing an agent, or the session itself, did or was stopped on.
 */
export type WorkStep =
  | {
      /**
       * The check that failed, where its tool named no file and line; a later pass settles it.
       */
      check: null | string;
      file: null | string;
      fixedBy: FixedBy | null;
      id: string;
      kind: 'finding';
      line: null | number;
      message: string;
      /**
       * The run's second it was raised at, which the findings of one hook's run share.
       */
      raisedAt: number;
      stage: CodeStage;
      tool: FindingTool | null;
    }
  | { agent: string; id: string; kind: 'agent' }
  | { checks: readonly string[]; id: string; kind: 'checks' }
  | {
      detail: string;
      id: string;
      kind: 'call';
      result: null | string;
      state: CallState;
      tool: string;
    }
  | {
      file: string;
      id: string;
      isReleased: boolean;
      kind: 'hold';
      rules: readonly HeldRule[];
      tool: string;
    }
  | { id: string; kind: 'note'; state: 'failed' | 'ok'; step: NodeStepKind; text: string }
  | { id: string; kind: 'rules'; titles: readonly string[] };

export type StepOf<Kind extends WorkStep['kind']> = Extract<WorkStep, { kind: Kind }>;

/**
 * Defines an agent a conversation set off, however deep another agent launched it.
 */
export interface AgentWork {
  endedAt: null | number;
  id: string;
  issue: null | number;
  model: null | string;
  /**
   * The agent that launched it, or null for one the session launched.
   */
  parent: null | string;
  pullRequest: null | number;
  startedAt: number;
  state: CallState;
  /**
   * What it says it is on, or null where it has said nothing.
   */
  status: null | string;
  steps: readonly WorkStep[];
  summary: null | string;
  task: string;
  type: string;
}

/**
 * Puts a step in place of the one with its id, or after the others where there is none.
 */
export const withStep = (steps: readonly WorkStep[], step: WorkStep): readonly WorkStep[] => {
  const index = steps.findIndex(({ id }) => id === step.id);
  return index < 0 ? [...steps, step] : steps.with(index, step);
};

export const openHold = (steps: readonly WorkStep[], file?: string): StepOf<'hold'> | undefined =>
  steps.findLast(
    (step): step is StepOf<'hold'> =>
      step.kind === 'hold' && !step.isReleased && (file === undefined || step.file === file),
  );

/**
 * Returns the findings still to be fixed.
 */
export const openFindings = (steps: readonly WorkStep[]): readonly StepOf<'finding'>[] =>
  steps.filter(
    (step): step is StepOf<'finding'> => step.kind === 'finding' && step.fixedBy === null,
  );

const RuleFile = /\.rule-(?:library|cards)\/(.+)\.md$/;

/**
 * Returns the id of the rule a path holds, in full or as its card, or null for any other file.
 */
export const ruleAt = (path: string): null | string => RuleFile.exec(path)?.at(1) ?? null;

const ruleTitle = (rule: string): string => (rule.split('/').at(-1) ?? rule).replaceAll('-', ' ');

/**
 * Adds a rule an agent read: to the write that waits on it, and otherwise to the rules it has been
 * reading one after another.
 */
export const readRule = (
  steps: readonly WorkStep[],
  { id, rule, title }: { id: string; rule: string; title: null | string },
): readonly WorkStep[] => {
  const hold = openHold(steps);
  const named = title ?? ruleTitle(rule);
  if (hold !== undefined) {
    const isNamed = hold.rules.some(entry => entry.id === rule);
    return withStep(steps, {
      ...hold,
      rules: isNamed
        ? hold.rules.map(entry => (entry.id === rule ? { ...entry, isRead: true } : entry))
        : [...hold.rules, { id: rule, isRead: true, title: named }],
    });
  }
  const last = steps.at(-1);
  return last?.kind === 'rules'
    ? last.titles.includes(named)
      ? steps
      : withStep(steps, { ...last, titles: [...last.titles, named] })
    : [...steps, { id, kind: 'rules', titles: [named] }];
};

/**
 * Turns the write under way on a file into one the write gate holds, so it stays told as held once
 * it is made again.
 */
export const holdWrite = (
  steps: readonly WorkStep[],
  {
    file,
    id,
    rules,
  }: { file: string; id: string; rules: readonly { id: string; title: string }[] },
): readonly WorkStep[] => {
  const write = steps.findLast(
    (step): step is StepOf<'call'> =>
      step.kind === 'call' && step.state === 'running' && step.detail === file,
  );
  return withStep(steps, {
    file,
    id: write?.id ?? id,
    isReleased: false,
    kind: 'hold',
    rules: rules.map(rule => ({ ...rule, isRead: false })),
    tool: write?.tool ?? 'Edit',
  });
};

export const releaseWrite = (steps: readonly WorkStep[], file: string): readonly WorkStep[] => {
  const hold = openHold(steps, file);
  return hold === undefined
    ? steps
    : withStep(steps, {
        ...hold,
        isReleased: true,
        rules: hold.rules.map(rule => ({ ...rule, isRead: true })),
      });
};

/**
 * Updates a call, or adds it. A write that was held keeps its line, and the one made after the
 * rules are read gets a line of its own.
 */
export const withCall = (steps: readonly WorkStep[], call: StepOf<'call'>): readonly WorkStep[] => {
  const known = steps.find(({ id }) => id === call.id);
  switch (known?.kind) {
    case 'agent':
    case 'checks':
    case 'finding':
    case 'note':
    case 'rules':
    case undefined:
      return withStep(steps, call);
    case 'call':
      return withStep(steps, { ...call, result: call.result ?? known.result });
    case 'hold':
      return known.isReleased ? withStep(steps, { ...call, id: `${call.id}/again` }) : steps;
  }
};

/**
 * Adds a check that passed to the ones that passed just before it, or settles the finding it was
 * run again for.
 */
export const passCheck = (
  steps: readonly WorkStep[],
  { check, id, stage }: { check: string; id: string; stage: CodeStage },
): readonly WorkStep[] => {
  const found = openFindings(steps).find(
    finding => finding.check === check && finding.stage === stage,
  );
  if (found !== undefined) {
    return withStep(steps, { ...found, fixedBy: 'agent' });
  }
  const last = steps.at(-1);
  return last?.kind === 'checks'
    ? withStep(steps, {
        ...last,
        checks: last.checks.includes(check) ? last.checks : [...last.checks, check],
      })
    : [...steps, { checks: [check], id, kind: 'checks' }];
};
