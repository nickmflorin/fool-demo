import { messageOf } from '@larder/node-lib/errors';
import {
  BoundableFields,
  ConfigKeys,
  PerTurnFloorKey,
} from '@tooling/monorepo/config/context-budget';
import { Repository } from '@tooling/monorepo/model';

import type { Measurement } from '../measure.mts';
import type { Ledger } from './file.mts';

import { readConfig } from '../load-config.mts';
import { measure } from '../measure.mts';

import { LedgerFileName, parseLedger } from './file.mts';

/**
 * Builds the ledger recorded for a measurement.
 *
 * Every type carries what a turn touching it pays and where that came from, because the headline
 * figure is mostly not about the type: `per-turn-floor` is charged to each of them identically, and
 * a reader given only the total reads it as the weight of the file type itself. The component
 * `scoped-tokens` is derived by subtraction rather than measured on its own, so the two components
 * always add up to the figure printed beside them.
 *
 * Types are keyed by their path and ordered by it rather than by cost, so a path overtaking another
 * moves one line instead of reordering the file. The comparison is by code point rather than
 * {@link String.localeCompare}, because a committed artifact has to render identically on every
 * machine that writes it.
 */
export const ledgerOf = (measured: Measurement): Ledger => ({
  measurements: Object.fromEntries(
    BoundableFields.map(field => [ConfigKeys[field], measured.tokens[field]]),
  ),
  [PerTurnFloorKey]: measured.perTurnTokens,
  types: Object.fromEntries(
    [...measured.types]
      .sort((left, right) => (left.path < right.path ? -1 : 1))
      .map(type => [
        type.path,
        {
          rules: type.rules.length,
          'scoped-tokens': type.tokens - measured.perTurnTokens,
          'turn-tokens': type.tokens,
        },
      ]),
  ),
});

/**
 * Defines one figure that moved between two ledgers.
 */
export interface LedgerDelta {
  /**
   * The figure in the ledger measured second, or null where that checkout does not measure the file
   * type at all.
   */
  readonly after: null | number;
  /**
   * The figure in the ledger measured first, or null where that checkout did not measure the file
   * type at all.
   */
  readonly before: null | number;
  /**
   * The figure's name, as the ledger and the policy file both spell it: a measurement key, the
   * per-turn floor, or a file type's path.
   */
  readonly label: string;
}

/**
 * Returns one entry per figure that moved between the committed ledger and the measured one.
 *
 * Types are compared on `scoped-tokens` rather than on what a turn pays, because the floor is
 * charged to every type identically: comparing the totals would answer a rule promoted into the
 * always-on tier with one entry per file type in the corpus, burying the one that says what
 * actually changed.
 */
export const diffBetween = (previous: Ledger, current: Ledger): LedgerDelta[] => {
  const typePaths = [...new Set([...Object.keys(previous.types), ...Object.keys(current.types)])];
  const scoped = (ledger: Ledger, path: string): number | undefined =>
    ledger.types[path]?.['scoped-tokens'];
  return [
    ...(previous[PerTurnFloorKey] === current[PerTurnFloorKey]
      ? []
      : [
          {
            after: current[PerTurnFloorKey],
            before: previous[PerTurnFloorKey],
            label: PerTurnFloorKey,
          },
        ]),
    ...BoundableFields.map(field => ConfigKeys[field])
      .filter(key => previous.measurements[key] !== current.measurements[key])
      .map(key => ({
        after: current.measurements[key],
        before: previous.measurements[key],
        label: key,
      })),
    ...typePaths
      .sort((left, right) => (left < right ? -1 : 1))
      .filter(path => scoped(previous, path) !== scoped(current, path))
      .map(path => ({
        after: scoped(current, path) ?? null,
        before: scoped(previous, path) ?? null,
        label: path,
      })),
  ];
};

/**
 * Renders one delta as the aligned line a terminal reads.
 *
 * A file type only one side measures prints the word rather than a figure, because zero is a real
 * measurement here (a type whose rules all moved into the always-on tier scores zero scoped tokens
 * and is still measured), so printing it for an absence would report the two cases identically.
 */
const deltaLine = (delta: LedgerDelta): string => {
  const side = (value: null | number, missing: string): string =>
    (value === null ? missing : String(value)).padStart(6);
  const moved = `${side(delta.before, 'absent')} → ${side(delta.after, 'gone')}`;
  return `  ${delta.label.padEnd(38)} ${moved}`;
};

export const deltaLines = (deltas: readonly LedgerDelta[]): string[] => deltas.map(deltaLine);

/**
 * Returns one line per figure that moved between the committed ledger and the measured one.
 */
export const deltasBetween = (previous: Ledger, current: Ledger): string[] =>
  deltaLines(diffBetween(previous, current));

/**
 * Answers whether the budget is switched on, and answers true wherever the policy cannot be read.
 *
 * An unreadable policy is a repository defect, and `yarn context-budget:report` reports it loudly,
 * with the offending key. Reporting it a second time from a comparison would put a parse error
 * somewhere nobody can act on it, so the read fails open and leaves the comparison to proceed.
 */
const isBudgetEnabled = (repoRoot: string): boolean => {
  try {
    return readConfig(repoRoot).isEnabled;
  } catch {
    return true;
  }
};

/**
 * Defines the two checkouts a comparison measures.
 */
export interface CheckoutPair {
  /**
   * The checkout the figures are measured from.
   */
  readonly base: string;
  /**
   * The checkout whose figures are compared against the base's, and whose policy decides whether
   * the comparison runs at all.
   */
  readonly head: string;
}

/**
 * Measures two checkouts and reports the figures that differ between them, head against base.
 *
 * Neither checkout's committed ledger is read. The figures come from the corpus each checkout
 * holds, so the answer is exact for any two trees (a pull request's fork point and its head above
 * all) and never depends on which of them last recorded its ledger.
 *
 * A budget the head disables reports nothing, which is what makes `enabled: false` a blanket switch
 * rather than one that stops the checker and leaves every other caller running.
 */
export const ledgerDiff = (pair: CheckoutPair): LedgerDelta[] =>
  isBudgetEnabled(pair.head)
    ? diffBetween(
        ledgerOf(measure(Repository.at(pair.base))),
        ledgerOf(measure(Repository.at(pair.head))),
      )
    : [];

/**
 * Measures two checkouts and reports the figures that differ between them as aligned lines.
 */
export const ledgerDeltas = (pair: CheckoutPair): string[] => deltaLines(ledgerDiff(pair));

/**
 * Defines how a drift report words its outcome.
 */
interface DriftReportOptions {
  /**
   * Whether the run wrote the measured ledger in place of the committed one.
   */
  readonly isWritten: boolean;
}

/**
 * Reports a committed ledger that did not match what the run just measured, and whether the run
 * wrote the measured one in its place.
 *
 * A committed ledger the schema rejects is reported here rather than thrown. A ledger written
 * before a change to the ledger's own shape reaches this path legitimately, which makes the
 * rejection an ordinary outcome rather than a defect, and a stack trace would bury the figures the
 * run measured.
 */
export const driftReport = (
  committed: null | string,
  current: Ledger,
  { isWritten }: DriftReportOptions,
): string[] => {
  if (committed === null) {
    return [
      isWritten
        ? `${LedgerFileName} did not exist and has been written.`
        : `${LedgerFileName} does not exist, and nothing was written.`,
    ];
  }
  try {
    return [
      isWritten
        ? `${LedgerFileName} did not match the measurement and has been rewritten:`
        : `${LedgerFileName} does not match the measurement, and was left as it is:`,
      ...deltasBetween(parseLedger(committed), current),
    ];
  } catch (rejection) {
    return [
      isWritten
        ? `${LedgerFileName} could not be read and has been rewritten:`
        : `${LedgerFileName} could not be read, and was left as it is:`,
      messageOf(rejection),
    ];
  }
};
