import type { CheckContextInput } from './types.mts';

import { RequiredCheckName } from '../../../config/pull-requests/landing.mts';
import { Lazy } from '../../base/lazy.mts';

import {
  CheckResult,
  CheckState,
  CheckVerdict,
  FailingCheckResult,
  PassingCheckResult,
  PendingCheckResult,
} from './constants.mts';

const FailingCheckResults = Object.values(FailingCheckResult);

const PassingCheckResults = Object.values(PassingCheckResult);

const PendingCheckResults = Object.values(PendingCheckResult);

const startedAtMillis = (check: CheckContextInput): number =>
  check.startedAt === null ? Number.NEGATIVE_INFINITY : Date.parse(check.startedAt);

const latestRunsBy = (
  checks: readonly CheckContextInput[],
  keyOf: (check: CheckContextInput) => string,
): readonly CheckContextInput[] => {
  const byKey = new Map<string, CheckContextInput>();
  for (const check of checks) {
    const key = keyOf(check);
    const held = byKey.get(key);
    if (held === undefined || startedAtMillis(check) >= startedAtMillis(held)) {
      byKey.set(key, check);
    }
  }
  return [...byKey.values()];
};

const workflowRunKeyOf = ({ name, workflow }: CheckContextInput): string =>
  JSON.stringify([workflow, name]);

/**
 * Drops each skipped run of a workflow job that also has a run that did not skip.
 *
 * GitHub records a skipped run of a job whose `if:` excludes the event that triggered it, and that
 * run can start after a run of the same job on another event. The newest run of a job is therefore
 * not always the one that decides it, and a skipped run would otherwise hide a failure from a run
 * that did execute.
 */
const withoutSupersededSkips = (checks: readonly CheckContextInput[]) => {
  const keysThatRan = new Set(
    checks.flatMap(check =>
      check.result === CheckResult.Skipped ? [] : [workflowRunKeyOf(check)],
    ),
  );
  return checks.filter(
    check => check.result !== CheckResult.Skipped || !keysThatRan.has(workflowRunKeyOf(check)),
  );
};

const uniqueNamesOf = (checks: readonly CheckContextInput[]) => [
  ...new Set(checks.map(({ name }) => name)),
];

export class CheckRollup {
  readonly #failing: Lazy<readonly string[]>;
  readonly #failingRuns: Lazy<readonly CheckContextInput[]>;
  readonly #latest: Lazy<readonly CheckContextInput[]>;
  readonly #notPassed: Lazy<readonly string[]>;
  readonly #pending: Lazy<readonly string[]>;
  readonly #required: Lazy<CheckVerdict>;
  readonly #requiredRun: Lazy<CheckContextInput | undefined>;

  private constructor(checks: readonly CheckContextInput[]) {
    this.#latest = new Lazy(() => latestRunsBy(withoutSupersededSkips(checks), workflowRunKeyOf));
    this.#requiredRun = new Lazy(() =>
      latestRunsBy(checks, ({ name }) => name).find(check => check.name === RequiredCheckName),
    );
    this.#required = new Lazy(() => {
      const context = this.#requiredRun.value;
      if (context === undefined) {
        return CheckVerdict.Missing;
      }
      if (context.result === CheckResult.Success) {
        return CheckVerdict.Success;
      }
      const isAwaitingNewerRun = context.result === CheckResult.Skipped && this.pending.length > 0;
      return isAwaitingNewerRun ||
        PendingCheckResults.includes(context.result as PendingCheckResult)
        ? CheckVerdict.Pending
        : CheckVerdict.Failure;
    });
    this.#failingRuns = new Lazy(() =>
      this.otherRunsWhere(result => FailingCheckResults.includes(result as FailingCheckResult)),
    );
    this.#failing = new Lazy(() => uniqueNamesOf(this.#failingRuns.value));
    this.#pending = new Lazy(() =>
      uniqueNamesOf(
        this.otherRunsWhere(result => PendingCheckResults.includes(result as PendingCheckResult)),
      ),
    );
    this.#notPassed = new Lazy(() =>
      uniqueNamesOf(
        this.otherRunsWhere(
          result =>
            !PassingCheckResults.includes(result as PassingCheckResult) &&
            !PendingCheckResults.includes(result as PendingCheckResult),
        ),
      ),
    );
  }

  public get failing(): readonly string[] {
    return this.#failing.value;
  }

  public get isTerminal(): boolean {
    switch (this.required) {
      case CheckVerdict.Failure:
      case CheckVerdict.Success:
        return true;
      case CheckVerdict.Missing:
      case CheckVerdict.Pending:
        return false;
    }
  }

  public get notPassed(): readonly string[] {
    return this.#notPassed.value;
  }

  public get pending(): readonly string[] {
    return this.#pending.value;
  }

  public get required(): CheckVerdict {
    return this.#required.value;
  }

  public get state(): CheckState {
    switch (this.required) {
      case CheckVerdict.Failure:
        return this.#requiredRun.value?.result === CheckResult.Skipped
          ? this.stateWithoutRequiredCheck
          : CheckState.Failing;
      case CheckVerdict.Missing:
        return this.stateWithoutRequiredCheck;
      case CheckVerdict.Pending:
        return CheckState.Pending;
      case CheckVerdict.Success:
        return CheckState.Passing;
    }
  }

  private get stateWithoutRequiredCheck(): CheckState {
    if (this.notPassed.length > 0) {
      return CheckState.Failing;
    }
    if (this.pending.length > 0) {
      return CheckState.Pending;
    }
    return this.otherRunsWhere(() => true).length === 0 ? CheckState.None : CheckState.Passing;
  }

  private otherRunsWhere(matches: (result: string) => boolean) {
    return this.#latest.value.filter(
      check => check.name !== RequiredCheckName && matches(check.result),
    );
  }

  public static of(checks: readonly CheckContextInput[]): CheckRollup {
    return new CheckRollup(checks);
  }

  public newlyFailingSince(earlier: CheckRollup) {
    const reportedKeys = new Set(earlier.#failingRuns.value.map(workflowRunKeyOf));
    return uniqueNamesOf(
      this.#failingRuns.value.filter(check => !reportedKeys.has(workflowRunKeyOf(check))),
    );
  }
}
