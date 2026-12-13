import type { CodeStage, FindingTool, NodeStepKind, RunEvent } from '../events.ts';

import { ruleCard } from '../rule-cards.ts';

export type CallState = 'done' | 'failed' | 'running';

/**
 * Defines who settled a finding: the agent it was handed to, a tool by itself, or the session that
 * dismissed it.
 */
export type FixedBy = 'dismissed' | Extract<RunEvent, { kind: 'finding.fixed' }>['by'];

export interface HeldRule {
  id: string;
  isRead: boolean;
  title: string;
}

/**
 * Defines what a write changed, as the few lines of it a log keeps.
 */
export interface WriteChange {
  added: number;
  excerpt: readonly string[];
  removed: number;
}

/**
 * Defines one thing an agent, or the session itself, did or was stopped on.
 */
export type WorkStep =
  | {
      /**
       * The checks that passed on it.
       */
      checks: readonly string[];
      files: readonly string[];
      id: string;
      kind: 'commit';
      /**
       * The words the commit hook refused it with, or null where it never did.
       */
      refusal: null | string;
      /**
       * The files the commit hook rewrote and staged again.
       */
      restaged: readonly string[];
      sha: null | string;
      state: CallState;
    }
  | {
      /**
       * The check that failed, where its tool named no file and line; a later pass settles it.
       */
      check: null | string;
      file: null | string;
      /**
       * What was done about it, in a few words, where the log says.
       */
      fix: null | string;
      fixedBy: FixedBy | null;
      id: string;
      /**
       * Whether the background judge found it, which the agent hears of only once it stops.
       */
      isJudged: boolean;
      kind: 'finding';
      line: null | number;
      message: string;
      /**
       * The stop or the commit it is handed back by, or null where the log names none.
       */
      notice: null | string;
      /**
       * The run's second it was raised at, which the findings of one hook's run share.
       */
      raisedAt: number;
      stage: CodeStage;
      tool: FindingTool | null;
    }
  | {
      /**
       * What its hook says of rules that attach to the write without holding it, each with the
       * titles of those it names.
       */
      advice: readonly { text: string; titles: readonly string[] }[];
      /**
       * How many of its rules a requirements card released, or null where the log does not say.
       */
      cards: null | number;
      /**
       * How many rules hold it, which can be more than the event names.
       */
      count: number;
      file: string;
      id: string;
      isReleased: boolean;
      kind: 'hold';
      rules: readonly HeldRule[];
      tool: string;
    }
  | { agent: string; id: string; kind: 'agent' }
  | {
      change: null | WriteChange;
      detail: string;
      id: string;
      kind: 'call';
      result: null | string;
      /**
       * A `held` call was denied by a hook, and the one made again after it is a call of its own.
       */
      state: 'held' | CallState;
      tool: string;
    }
  | { checks: readonly string[]; id: string; kind: 'checks' }
  | { id: string; isSettled: boolean; kind: 'stop'; text: string }
  | { id: string; kind: 'deferred'; text: string }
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

/**
 * Returns the stop or the refused commit that still holds its agent, which a finding raised at that
 * moment is handed back by.
 */
export const openNotice = (steps: readonly WorkStep[], stage: CodeStage): null | string => {
  switch (stage) {
    case 'after-write':
    case 'ci':
    case 'push':
    case 'write-gate':
      return null;
    case 'commit': {
      // A commit refused earlier keeps its own findings, and one made since has yet to be refused.
      const last = steps.findLast((step): step is StepOf<'commit'> => step.kind === 'commit');
      return last === undefined || last.refusal === null ? null : last.id;
    }
    case 'stop':
      return steps.findLast(step => step.kind === 'stop' && !step.isSettled)?.id ?? null;
  }
};

/**
 * Returns the steps between two points of a conversation, with each finding beside the notice that
 * hands it back, however much later it was found.
 */
export const stepsWithin = (
  steps: readonly WorkStep[],
  { from, to }: { from: number; to: number },
): readonly WorkStep[] => {
  const places = new Map(steps.map(({ id }, index) => [id, index]));
  return steps.filter((step, index) => {
    const place = (step.kind === 'finding' ? places.get(step.notice ?? '') : undefined) ?? index;
    return place >= from && place < to;
  });
};

/**
 * Tells what the check runner said as an agent stopped. A stop that held nothing says nothing.
 */
export const runStop = (
  steps: readonly WorkStep[],
  { id, seq, state, text }: Omit<Extract<RunEvent, { kind: 'stop.run' }>, 'agentId'>,
): readonly WorkStep[] => {
  switch (state) {
    case 'held':
      return openNotice(steps, 'stop') === null && text !== undefined
        ? [...steps, { id: `${id}/${seq}`, isSettled: false, kind: 'stop', text }]
        : steps;
    case 'passed':
      return steps.map(step => (step.kind === 'stop' ? { ...step, isSettled: true } : step));
    case 'started':
      return steps;
  }
};

/**
 * Brings a commit's one line up to date with what its hook did, and hands it the findings that
 * refuse it.
 */
export const runCommit = (
  steps: readonly WorkStep[],
  { files, id, restaged, sha, state, text }: Extract<RunEvent, { kind: 'commit.run' }>,
): readonly WorkStep[] => {
  const known = steps.find(
    (step): step is StepOf<'commit'> => step.kind === 'commit' && step.id === id,
  );
  const commit: StepOf<'commit'> = {
    checks: known?.checks ?? [],
    files: [...new Set(files)],
    id,
    kind: 'commit',
    refusal: known?.refusal ?? null,
    restaged: [...new Set([...(known?.restaged ?? []), ...restaged])],
    sha,
    state: 'running',
  };
  switch (state) {
    case 'committed':
      return withStep(steps, { ...commit, state: 'done' });
    case 'refused':
      return withStep(
        steps.map(step =>
          step.kind === 'finding' && step.stage === 'commit' && step.notice === null
            ? { ...step, notice: id }
            : step,
        ),
        {
          ...commit,
          refusal: text ?? 'check-runner (at-commit) refuses the commit',
          state: 'failed',
        },
      );
    case 'restaged':
    case 'started':
      return withStep(steps, commit);
  }
};

/**
 * Adds what a write changed to the call that made it. A write that is held has changed nothing yet.
 */
export const changeFile = (
  steps: readonly WorkStep[],
  {
    added,
    excerpt = [],
    file,
    removed = 0,
  }: Omit<Extract<RunEvent, { kind: 'code.written' }>, 'agentId'>,
): readonly WorkStep[] => {
  const write = steps.findLast(
    (step): step is StepOf<'call'> => step.kind === 'call' && step.detail === file,
  );
  return write === undefined || added === undefined
    ? steps
    : withStep(steps, { ...write, change: { added, excerpt, removed } });
};

const RuleFile = /\.rule-(?:library|cards)\/(.+)\.md$/;

/**
 * Returns the id of the rule a path holds, in full or as its card, or null for any other file.
 */
export const ruleAt = (path: string): null | string => RuleFile.exec(path)?.at(1) ?? null;

/**
 * Names a rule as its own page does, whatever a session calls it.
 */
const ruleTitle = (rule: string, given: null | string): string =>
  (ruleCard(rule)?.title ?? given ?? (rule.split('/').at(-1) ?? rule).replaceAll('-', ' ')).replace(
    / \(code = .*\)$/,
    '',
  );

const HeldCount = /is held on (\d+) rule\(s\)/;

/**
 * Adds a rule an agent read: to the write that waits on it, and otherwise to the rules it has been
 * reading one after another.
 */
export const readRule = (
  steps: readonly WorkStep[],
  { id, rule, title }: { id: string; rule: string; title: null | string },
): readonly WorkStep[] => {
  const hold = openHold(steps);
  const named = ruleTitle(rule, title);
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
 * Adds to a held write the rules its hook only advises.
 */
export const adviseWrite = (
  steps: readonly WorkStep[],
  { file, rules, text }: Omit<Extract<RunEvent, { kind: 'gate.advised' }>, 'agentId'>,
): readonly WorkStep[] => {
  const hold = openHold(steps, file);
  return hold === undefined
    ? steps
    : withStep(steps, {
        ...hold,
        advice: [
          ...hold.advice,
          { text, titles: rules.map(({ id, title }) => ruleTitle(id, title)) },
        ],
      });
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
    text,
  }: {
    file: string;
    id: string;
    rules: readonly { id: string; title: string }[];
    text?: string;
  },
): readonly WorkStep[] => {
  const write = steps.findLast(
    (step): step is StepOf<'call'> =>
      step.kind === 'call' && step.state === 'running' && step.detail === file,
  );
  const open = openHold(steps, file);
  const count = Math.max(rules.length, Number(HeldCount.exec(text ?? '')?.at(1) ?? 0));
  // Two edits of a file made at once are both held on its rules, which is one hold to a viewer.
  const isSame =
    open?.count === count &&
    open.rules.length === rules.length &&
    open.rules.every(({ id: known, isRead }, index) => !isRead && known === rules.at(index)?.id);
  // A write held again met the rules it was first held on, and only the last hold is released.
  return withStep(isSame ? steps.filter(step => step !== open) : releaseWrite(steps, { file }), {
    advice: isSame ? open.advice : [],
    cards: null,
    count,
    file,
    id: write?.id ?? id,
    isReleased: false,
    kind: 'hold',
    rules: rules.map(rule => ({
      id: rule.id,
      isRead: false,
      title: ruleTitle(rule.id, rule.title),
    })),
    tool: write?.tool ?? 'Edit',
  });
};

export const releaseWrite = (
  steps: readonly WorkStep[],
  { cards, file }: Pick<Extract<RunEvent, { kind: 'gate.released' }>, 'cards' | 'file'>,
): readonly WorkStep[] => {
  const hold = openHold(steps, file);
  return hold === undefined
    ? steps
    : withStep(steps, {
        ...hold,
        cards: cards ?? null,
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
    case 'commit':
    case 'deferred':
    case 'finding':
    case 'note':
    case 'rules':
    case 'stop':
    case undefined:
      return withStep(steps, call);
    case 'call':
      return withStep(steps, {
        ...call,
        change: call.change ?? known.change,
        result: call.result ?? known.result,
      });
    case 'hold':
      // The write made again is a call of its own, and keeps what it changed as any call does.
      return known.isReleased ? withCall(steps, { ...call, id: `${call.id}/again` }) : steps;
  }
};

/**
 * Returns the step a check that passed adds its name to: the commit it ran for, or the last one.
 */
const checkedStep = (steps: readonly WorkStep[], stage: CodeStage): undefined | WorkStep => {
  switch (stage) {
    case 'after-write':
    case 'ci':
    case 'push':
    case 'stop':
    case 'write-gate':
      return steps.at(-1);
    case 'commit':
      return (
        steps.findLast(step => step.kind === 'commit' && step.state !== 'done') ?? steps.at(-1)
      );
  }
};

/**
 * Adds a check that passed to the commit it ran for or to the ones that passed just before it, or
 * settles the finding it was run again for.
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
  const last = checkedStep(steps, stage);
  return last !== undefined && 'checks' in last
    ? withStep(steps, { ...last, checks: [...new Set([...last.checks, check])] })
    : [...steps, { checks: [check], id, kind: 'checks' }];
};
