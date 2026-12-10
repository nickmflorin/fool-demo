import type {
  RuleDiffFileRecord,
  RuleDiffFileSettlement,
  RuleDiffJudgedViolation,
  RuleDiffSettlementsParts,
  RuleDiffTimedSettlement,
  RuleDiffUsage,
} from './types.mts';

import { Lazy } from '../../base/index.mts';

import { RuleDiffVerdictKind, RuleDiffVia } from './types.mts';

const DroppedCauses = 'not a listed rule, another file, or a requirement not on the card';

const NoUsage: RuleDiffUsage = { costUsd: 0, durationMs: 0, inputTokens: 0, outputTokens: 0 };

const droppedNotesOf = (dropped: number, path: string): readonly string[] =>
  dropped === 0 ? [] : [`rule-diff dropped ${dropped} violation(s) on ${path}: ${DroppedCauses}`];

const notesOf = (settlement: RuleDiffFileSettlement): readonly string[] => {
  switch (settlement.via) {
    case RuleDiffVia.Judged:
      return droppedNotesOf(settlement.dropped ?? 0, settlement.task.path);
    case RuleDiffVia.Running:
      return [`rule-diff: ${settlement.task.path} is being judged by process ${settlement.pid}`];
    case RuleDiffVia.Stored:
      return [];
    case RuleDiffVia.Unavailable:
      return [`rule-diff skipped ${settlement.task.path}: ${settlement.reason}`];
  }
};

const fileRecordsOf = ({ settlement, waitedMs }: RuleDiffTimedSettlement): RuleDiffFileRecord[] => [
  { key: settlement.task.key, path: settlement.task.path, via: settlement.via, waitedMs },
  ...(typeof settlement.cancelled === 'string'
    ? [
        {
          key: settlement.cancelled,
          path: settlement.task.path,
          via: RuleDiffVia.Cancelled,
          waitedMs: 0,
        },
      ]
    : []),
];

/**
 * Holds how each file of a rule-diff run settled and answers over them: the violations found, the
 * model usage summed over every call, the per-file records, the notes and the paths with no
 * verdict.
 */
export class RuleDiffSettlements {
  public readonly waitedMs: number;
  readonly #timed: readonly RuleDiffTimedSettlement[];
  readonly #usages = new Lazy((): readonly RuleDiffUsage[] =>
    this.#timed.flatMap(({ settlement }) =>
      settlement.usage === undefined ? [] : [settlement.usage],
    ),
  );
  readonly #usage = new Lazy(
    (): RuleDiffUsage =>
      this.#usages.value.reduce(
        (total, usage) => ({
          costUsd: total.costUsd + usage.costUsd,
          durationMs: total.durationMs + usage.durationMs,
          inputTokens: total.inputTokens + usage.inputTokens,
          outputTokens: total.outputTokens + usage.outputTokens,
        }),
        NoUsage,
      ),
  );
  readonly #violations = new Lazy((): readonly RuleDiffJudgedViolation[] =>
    this.#timed.flatMap(({ settlement: { task, verdict } }) =>
      verdict?.kind === RuleDiffVerdictKind.Violations
        ? verdict.violations.map(violation => ({
            headBlob: task.headBlob,
            path: task.path,
            requirement: violation.requirement,
            rule: violation.rule,
            violation,
          }))
        : [],
    ),
  );

  private constructor({ timed, waitedMs }: RuleDiffSettlementsParts) {
    this.#timed = timed;
    this.waitedMs = waitedMs;
  }

  public get fileRecords(): readonly RuleDiffFileRecord[] {
    return this.#timed.flatMap(fileRecordsOf);
  }

  public get judgedCount(): number {
    return this.#usages.value.length;
  }

  public get notes(): readonly string[] {
    return this.#timed.flatMap(({ settlement }) => notesOf(settlement));
  }

  public get unsettledPaths(): readonly string[] {
    return this.#timed.flatMap(({ settlement }) =>
      settlement.verdict === undefined ? [settlement.task.path] : [],
    );
  }

  public get usage(): RuleDiffUsage {
    return this.#usage.value;
  }

  public get violations(): readonly RuleDiffJudgedViolation[] {
    return this.#violations.value;
  }

  public static of(parts: RuleDiffSettlementsParts): RuleDiffSettlements {
    return new RuleDiffSettlements(parts);
  }
}
