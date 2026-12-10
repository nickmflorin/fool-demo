import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { stdout } from '@larder/node-lib/output/stdout';
import { readJsonFile } from '@tooling/lib/json-file';
import type { CheckFamily } from '@tooling/monorepo/config/local-verifying';
import {
  LocalVerifyingCache,
  LoopBudgetSeconds,
  RoundGatedFamilies,
  RunsBeforeAsk,
  SlowRunSeconds,
} from '@tooling/monorepo/config/local-verifying';

import type { Check, CheckRecord, Planned } from './types.mts';
import type { RoundAnchor, RunSecondsLine } from '../../schemas.mts';

import { RoundAnchorSchema, RunSecondsLineSchema, TestRunScope } from '../../schemas.mts';
import { commandScopeKeyOf } from '../../test-commands.mts';

import { gitLines } from './checkout.mts';
import { readRecord, writeRecord } from './records.mts';

const ChangedFilesShown = 10;

type RoundGatedFamily = (typeof RoundGatedFamilies)[number];

const GatedFamilies: ReadonlySet<CheckFamily> = new Set(RoundGatedFamilies);

const isRoundGatedFamily = (family: CheckFamily): family is RoundGatedFamily =>
  GatedFamilies.has(family);

/**
 * Defines the counts a check's record carries into its next run: the runs since the later of the
 * last PASSING and the newest base update, and the seconds spent in the current time window.
 */
export interface RoundCounts {
  readonly runs: number;
  readonly windowSeconds: number;
}

/**
 * Defines what a check's round counts are taken against.
 */
export interface RoundCountsOptions {
  /**
   * The ISO instant since which HEAD has held the newest base update, or undefined where none
   * was read, so the round counts from the last PASSING alone.
   */
  readonly baseTakenAt: string | undefined;
  readonly root: string;
  readonly seconds: number;
}

/**
 * Defines one check that has run since the later of the last PASSING and the newest base update,
 * with its family and its latest record.
 */
export interface CheckRound {
  /**
   * The command the check's next run will execute, which differs from the record's command, the
   * previous run's, where the plan flipped from a coverage delta to a whole `test:cov` under the
   * same check id.
   */
  readonly command?: string;
  readonly family: CheckFamily;
  readonly id: string;
  readonly record: CheckRecord;
}

/**
 * Defines what the loop has spent since the later of the last PASSING and the newest base update,
 * and in the current time window.
 */
export interface RoundTally {
  readonly rounds: readonly CheckRound[];
  readonly runs: number;
  readonly seconds: number;
  /**
   * The checks that have run since the current time window opened.
   */
  readonly windowRounds: readonly CheckRound[];
}

/**
 * Defines what a round tally counts from besides the last PASSING.
 */
export interface RoundTallyOptions {
  /**
   * The ISO instant since which HEAD has held the newest base update, or undefined where none
   * was read, so the round counts from the last PASSING alone.
   */
  readonly baseTakenAt: string | undefined;
}

export interface TriggerQuery {
  readonly root: string;
  readonly tree: string;
}

const roundAnchorPath = (root: string): string => join(root, LocalVerifyingCache.rounds);

/**
 * Reads the round anchor a checkout's rounds are counted from, or an empty anchor where none has
 * been stamped.
 */
export const readRoundAnchor = (root: string): RoundAnchor =>
  readJsonFile(roundAnchorPath(root), { schema: RoundAnchorSchema }).data ?? {};

const writeRoundAnchor = (root: string, anchor: RoundAnchor): void => {
  mkdirSync(join(root, LocalVerifyingCache.root), { recursive: true });
  writeFileSync(roundAnchorPath(root), `${JSON.stringify(anchor, null, 2)}\n`);
};

const latestOf = (...instants: readonly (string | undefined)[]): string | undefined =>
  instants
    .filter(at => at !== undefined)
    .toSorted()
    .at(-1);

const windowStartOf = (anchor: RoundAnchor): string | undefined =>
  latestOf(anchor.passedAt, anchor.windowFrom);

const roundStartOf = (anchor: RoundAnchor, baseTakenAt: string | undefined): string | undefined =>
  latestOf(anchor.passedAt, baseTakenAt);

const ranSince = (record: CheckRecord, since: string | undefined): boolean =>
  since === undefined || (record.at !== undefined && record.at > since);

/**
 * Counts a check's runs since the later of the last PASSING and the newest base update, and its
 * seconds in the current time window, with the run just finished included.
 *
 * A record's other fields describe single runs, and the time budget needs the time spent across
 * every repeat.
 */
export const roundCountsAfter = (
  prior: CheckRecord | null,
  { baseTakenAt, root, seconds }: RoundCountsOptions,
): RoundCounts => {
  const anchor = readRoundAnchor(root);
  const inRound = prior !== null && ranSince(prior, roundStartOf(anchor, baseTakenAt));
  const inWindow = prior !== null && ranSince(prior, windowStartOf(anchor));
  return {
    runs: (inRound ? (prior.runs ?? 0) : 0) + 1,
    windowSeconds: (inWindow ? (prior.windowSeconds ?? 0) : 0) + seconds,
  };
};

/**
 * Stamps the round anchor with a PASSING, from which every check's runs and the time budget are
 * counted afresh.
 */
export const markRoundPassed = (root: string): void =>
  writeRoundAnchor(root, {
    ...readRoundAnchor(root),
    passedAt: new Date().toISOString(),
  });

/**
 * Opens a new time window on the round anchor, so the time budget counts from now.
 *
 * The time budget needs a way to restart that does not wait for a PASSING.
 */
export const openTimeWindow = (root: string): void =>
  writeRoundAnchor(root, {
    ...readRoundAnchor(root),
    windowFrom: new Date().toISOString(),
  });

/**
 * Records the wall seconds one `run` call took, as a line of the run-seconds file the time budget
 * is summed from.
 */
export const chargeWindowSeconds = (root: string, seconds: number): void => {
  mkdirSync(join(root, LocalVerifyingCache.root), { recursive: true });
  appendFileSync(
    join(root, LocalVerifyingCache.runSeconds),
    `${JSON.stringify({ at: new Date().toISOString(), seconds })}\n`,
  );
};

const runSecondsLineOf = (text: string): RunSecondsLine[] => {
  if (text === '') {
    return [];
  }
  try {
    const parsed = RunSecondsLineSchema.safeParse(JSON.parse(text));
    return parsed.success ? [parsed.data] : [];
  } catch (error) {
    stdout.warn(`note: a run-seconds line could not be read, so it is left out: ${text}`, {
      cause: error,
    });
    return [];
  }
};

const runSecondsSince = (root: string, since: string | undefined): number => {
  const path = join(root, LocalVerifyingCache.runSeconds);
  return existsSync(path)
    ? readFileSync(path, 'utf8')
        .split('\n')
        .flatMap(runSecondsLineOf)
        .reduce(
          (total, line) => (since === undefined || line.at > since ? total + line.seconds : total),
          0,
        )
    : 0;
};

/**
 * Marks a check's latest record continued, so its next run passes the triggers once, and answers
 * whether a record existed to mark.
 */
export const continueCheck = (id: string, root: string): boolean => {
  const record = readRecord({ id, root });
  if (record === null) {
    return false;
  }
  writeRecord({ id, record: { ...record, continued: true }, root });
  return true;
};

/**
 * Tallies the planned checks that have run since the later of the last PASSING and the newest base
 * update, beside the checks and the seconds the run-seconds file records since the current time
 * window opened.
 */
export const roundTallyOf = (
  checks: readonly Check[],
  root: string,
  { baseTakenAt }: RoundTallyOptions,
): RoundTally => {
  const anchor = readRoundAnchor(root);
  const roundStart = roundStartOf(anchor, baseTakenAt);
  const windowStart = windowStartOf(anchor);

  const recorded = checks.flatMap(check => {
    const record = readRecord({ id: check.id, root });
    return record === null
      ? []
      : [{ command: check.command, family: check.family, id: check.id, record }];
  });
  const rounds = recorded.filter(round => ranSince(round.record, roundStart));
  return {
    rounds,
    runs: Math.max(0, ...rounds.map(round => round.record.runs ?? 0)),
    seconds: runSecondsSince(root, windowStart),
    windowRounds: recorded.filter(round => ranSince(round.record, windowStart)),
  };
};

const changedSinceOf = (record: CheckRecord, { root, tree }: TriggerQuery): string => {
  if (record.tree === undefined) {
    return 'no recorded tree to compare';
  }
  let changed: string[];
  try {
    changed = gitLines(root, ['diff-tree', '-r', '--no-renames', '--name-only', record.tree, tree]);
  } catch (error) {
    stdout.warn(`note: the tree ${record.tree} the last run saw is gone`, { cause: error });
    return 'its recorded tree is gone';
  }
  const shown = changed.slice(0, ChangedFilesShown).join(', ');

  const more =
    changed.length > ChangedFilesShown ? ` and ${changed.length - ChangedFilesShown} more` : '';
  return changed.length === 0 ? 'no file changed' : `${shown}${more}`;
};

const isNarrowRepeat = (record: CheckRecord, plannedCommand: string | undefined): boolean =>
  record.scope === TestRunScope.Narrow &&
  record.command !== undefined &&
  plannedCommand !== undefined &&
  commandScopeKeyOf(record.command) === commandScopeKeyOf(plannedCommand);

/**
 * Lists the refusals a check's round raises: a run at {@link RunsBeforeAsk} since the later of the
 * last PASSING and the newest base update, and a repeat of a run slower than {@link
 * SlowRunSeconds}, none where the check was continued or its family is not one of the {@link
 * RoundGatedFamilies}.
 *
 * A flat round count cannot tell a converging loop from a stuck one, and a stopping point that is
 * only written down is never enforced. The triggers therefore weigh what the loop has cost, and
 * each refusal is a check-in rather than a verdict.
 *
 * Rerunning the specs a change reaches is cheap and converging, so a repeat count alone does not
 * signal a stuck loop on a narrow test check whose planned command has the same
 * {@link commandScopeKeyOf} key. The slow repeat and the time budget still bound such a run.
 *
 * The key has to match because the refusal guards the run about to start, not the one recorded. A
 * whole suite planned after three narrow runs is therefore still refused, which the slow-repeat
 * trigger cannot do, since the narrow run it weighs was fast.
 *
 * @see {@link RoundGatedFamilies} for why only the expensive families are refused.
 */
export const checkTriggersOf = (
  { command, family, id, record }: CheckRound,
  query: TriggerQuery,
): string[] => {
  if (record.continued === true || !isRoundGatedFamily(family)) {
    return [];
  }
  const runs = record.runs ?? 0;
  const seconds = record.seconds ?? 0;
  return [
    ...(runs >= RunsBeforeAsk - 1 && !isNarrowRepeat(record, command)
      ? [
          `refused ${id} · trigger: run ${runs + 1} since the last pass or base update · ` +
            `cause: it has run ${runs} time(s) and gone stale again each time; ` +
            `changed since its last run: ${changedSinceOf(record, query)}` +
            `${record.dirtied === true ? '; its last run dirtied the tree' : ''}`,
        ]
      : []),
    ...(seconds > SlowRunSeconds && runs >= 1
      ? [
          `refused ${id} · trigger: slow repeat · cause: its last run took ${seconds}s, over ` +
            `${SlowRunSeconds}s`,
        ]
      : []),
  ];
};

/**
 * Raises the time-budget refusal where the loop has spent more than {@link LoopBudgetSeconds} in
 * the current time window, or null where it has not.
 *
 * @see {@link checkTriggersOf} for why the triggers weigh cost rather than count rounds.
 */
export const budgetTriggerOf = (tally: RoundTally): null | string =>
  tally.seconds > LoopBudgetSeconds
    ? `refused · trigger: time budget · cause: ${tally.seconds}s spent since the last PASSING or ` +
      `\`continue --time\`, over ${LoopBudgetSeconds}s: ` +
      tally.windowRounds
        .map(
          round =>
            `${round.id} ${round.record.runs ?? 0} run(s) ${round.record.windowSeconds ?? 0}s`,
        )
        .join(', ')
    : null;

/**
 * Lists the refusals that stop a run of the named checks: each check's own triggers, and the time
 * budget's where any check is named.
 */
export const tierRefusalsOf = (
  ids: ReadonlySet<string>,
  { baseTakenAt, plan }: Pick<Planned, 'baseTakenAt' | 'plan'>,
  root: string,
): string[] => {
  const tally = roundTallyOf(plan.allChecks, root, { baseTakenAt });
  return [
    ...tally.rounds.flatMap(round =>
      ids.has(round.id) ? checkTriggersOf(round, { root, tree: plan.tree }) : [],
    ),
    ...(ids.size === 0 ? [] : [budgetTriggerOf(tally)].filter(refusal => refusal !== null)),
  ];
};
