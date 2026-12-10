import { mapConcurrently } from '@tooling/lib/concurrency';
import type { Result } from '@tooling/lib/errors';

import type {
  RigidityScreenCell,
  RigidityScreenInput,
  RigidityScreenOptions,
  RigidityScreenReport,
  RigidityTier,
  RigidityUncounted,
} from './types.mts';
import type { RecordedWrite } from '../recorded-write.mts';
import type {
  RuleViolationCount,
  RuleViolationCounter,
  RuleViolationCountError,
} from '../rule-violations/index.mts';
import type { ILibraryRule } from '../types.mts';

import { RuleDiffMaxParallelJudgments } from '../../../config/checks.mts';
import { RuleViolationCountFailure } from '../rule-violations/index.mts';

import { RigidityTiers, UnknownModelTier } from './types.mts';

type CountResult = Result<RuleViolationCount, RuleViolationCountError>;

interface Placement {
  readonly covered: boolean;
  readonly tier: RigidityTier;
  readonly write: RecordedWrite;
}

interface ScreenRun {
  readonly rule: ILibraryRule;
  readonly sampleSize: number;
  readonly writes: readonly RecordedWrite[];
}

interface SampledRow {
  readonly rule: ILibraryRule;
  readonly tier: RigidityTier;
  readonly withoutRule: readonly RecordedWrite[];
  readonly withRule: readonly RecordedWrite[];
}

interface SampledCount {
  readonly cell: readonly RecordedWrite[];
  readonly result: CountResult;
}

const requirePositiveInteger = (option: 'sampleSize', value: number): void => {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new RangeError(
      `The rigidity screen's ${option} must be a positive integer, not ${value}.`,
    );
  }
};

const sampledOf = (placements: readonly Placement[], sampleSize: number): RecordedWrite[] => {
  if (placements.length <= sampleSize) {
    return placements.map(({ write }) => write);
  }
  const picked = new Set(
    Array.from({ length: sampleSize }, (_slot, slot) =>
      Math.floor((slot * placements.length) / sampleSize),
    ),
  );
  return placements.flatMap(({ write }, position) => (picked.has(position) ? [write] : []));
};

const tallyOf = (
  codes: readonly RuleViolationCountFailure[],
  code: RuleViolationCountFailure,
): number => codes.reduce((total, each) => (each === code ? total + 1 : total), 0);

const uncountedOf = (codes: readonly RuleViolationCountFailure[]): RigidityUncounted => ({
  [RuleViolationCountFailure.Oversized]: tallyOf(codes, RuleViolationCountFailure.Oversized),
  [RuleViolationCountFailure.Unavailable]: tallyOf(codes, RuleViolationCountFailure.Unavailable),
  [RuleViolationCountFailure.Unmeasurable]: tallyOf(codes, RuleViolationCountFailure.Unmeasurable),
  [RuleViolationCountFailure.Unsampled]: tallyOf(codes, RuleViolationCountFailure.Unsampled),
});

const cellOf = (results: readonly CountResult[]): RigidityScreenCell => {
  const found = results.flatMap(result =>
    result.error === undefined && result.data.applies ? [result.data.violations] : [],
  );
  const violations = found.reduce((total, count) => total + count, 0);
  return {
    counted: found.length,
    rate: found.length === 0 ? null : violations / found.length,
    uncounted: uncountedOf(
      results.flatMap(({ error }) => (error === undefined ? [] : [error.code])),
    ),
    violations,
  };
};

const resultsIn = (
  resultsByCell: ReadonlyMap<readonly RecordedWrite[], readonly CountResult[]>,
  cell: readonly RecordedWrite[],
): readonly CountResult[] => resultsByCell.get(cell) ?? [];

const groupedByCell = (
  counts: readonly SampledCount[],
): ReadonlyMap<readonly RecordedWrite[], readonly CountResult[]> =>
  counts.reduce(
    (groups, { cell, result }) => groups.set(cell, [...(groups.get(cell) ?? []), result]),
    new Map<readonly RecordedWrite[], readonly CountResult[]>(),
  );

/**
 * Tallies, for each rule and model tier, how often a judge finds a recorded write violating the
 * rule, apart by whether the write's context had read or been carded the rule.
 *
 * An edit whose transcript recorded no original file is counted apart rather than tallied.
 */
export class RigidityScreen {
  readonly #counter: RuleViolationCounter;

  private constructor({ counter }: RigidityScreenOptions) {
    this.#counter = counter;
  }

  #placementsOf({ rule, writes }: ScreenRun): readonly Placement[] {
    return writes.flatMap(write => {
      const held = this.#counter.heldStemsOf(write, rule);
      return held.has(rule.stem)
        ? [
            {
              covered: !write.uncoveredOf(held).includes(rule.stem),
              tier: write.model ?? UnknownModelTier,
              write,
            },
          ]
        : [];
    });
  }

  #sampledRowsOf(run: ScreenRun): readonly SampledRow[] {
    const placements = this.#placementsOf(run);
    return RigidityTiers.flatMap(tier => {
      const inTier = placements.filter(placement => placement.tier === tier);
      return inTier.length === 0
        ? []
        : [
            {
              rule: run.rule,
              tier,
              withoutRule: sampledOf(
                inTier.filter(placement => !placement.covered),
                run.sampleSize,
              ),
              withRule: sampledOf(
                inTier.filter(placement => placement.covered),
                run.sampleSize,
              ),
            },
          ];
    });
  }

  public static of(options: RigidityScreenOptions): RigidityScreen {
    return new RigidityScreen(options);
  }

  /**
   * Judges, for each rule and tier, an evenly spaced sample of at most `sampleSize` held writes in
   * each of the with-rule and without-rule cells, in arrival order, and tallies their violations
   * and the writes it could not count.
   *
   * A retried write is skipped, because it duplicates its retry. An edit whose transcript recorded
   * no original file is left out of every cell and counted once in
   * {@link RigidityScreenReport.notJudged}.
   *
   * The even spacing keeps a capped cell from judging only the oldest sessions, which were written
   * under older rule text and older models.
   */
  public async screen({
    concurrency = RuleDiffMaxParallelJudgments,
    rules,
    sampleSize,
    writes,
  }: RigidityScreenInput): Promise<RigidityScreenReport> {
    requirePositiveInteger('sampleSize', sampleSize);
    const attempted = writes.filter(write => !write.isRetried);
    const judgeable = attempted.filter(write => write.isJudgeable);
    const rows = rules.flatMap(rule =>
      this.#sampledRowsOf({ rule, sampleSize, writes: judgeable }),
    );
    const jobs = rows.flatMap(row =>
      [row.withRule, row.withoutRule].flatMap(cell =>
        cell.map(write => ({ cell, rule: row.rule, write })),
      ),
    );
    const counts = await mapConcurrently(
      jobs,
      async ({ cell, rule, write }): Promise<SampledCount> => ({
        cell,
        result: await this.#counter.countIn(write, rule),
      }),
      { limit: concurrency },
    );
    const resultsByCell = groupedByCell(counts);
    return {
      notJudged: attempted.length - judgeable.length,
      rows: rows.map(row => ({
        stem: row.rule.stem,
        tier: row.tier,
        withoutRule: cellOf(resultsIn(resultsByCell, row.withoutRule)),
        withRule: cellOf(resultsIn(resultsByCell, row.withRule)),
      })),
    };
  }
}
