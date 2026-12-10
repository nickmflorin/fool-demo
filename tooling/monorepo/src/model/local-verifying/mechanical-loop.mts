import type {
  FailedCheckRun,
  LeftOutCheck,
  MechanicalFailure,
  MechanicalLoopOptions,
  MechanicalStop,
  PendingCheck,
} from './types.mts';

import { FanOutPolicy } from '../../config/checks.mts';
import {
  CheckFamily,
  FamilyTiers,
  FanOutWorkspaceLimit,
  FixAttemptsBeforeAsk,
  LocalVerifyingFileFamily,
  MechanicalLoopPasses,
} from '../../config/local-verifying.mts';
import { Lazy } from '../base/lazy.mts';

import { MechanicalOutcome } from './mechanical-outcome.mts';
import { CheckRunState, FailureReason, FailureRoute, MechanicalStopKind } from './types.mts';

interface LoopState {
  readonly fixes: ReadonlyMap<string, number>;
  readonly leftToCi: readonly LeftOutCheck[];
  readonly passes: number;
}

/**
 * Runs the pending local-verifying checks a tier at a time, hands a failed format or lint check to
 * its fixer, and stops where every check has settled or a decision is due.
 */
export class MechanicalLoop {
  readonly #options: MechanicalLoopOptions;
  readonly #narrowSet = new Lazy(
    (): ReadonlySet<string> =>
      new Set(
        this.#options.changedPaths.flatMap(
          path => this.#options.repository.findWorkspace({ path })?.name ?? [],
        ),
      ),
  );

  private constructor(options: MechanicalLoopOptions) {
    this.#options = options;
  }

  static #fileRouteOf(fileFamily: LocalVerifyingFileFamily): FailureRoute {
    switch (fileFamily) {
      case LocalVerifyingFileFamily.Format:
      case LocalVerifyingFileFamily.Lint:
        return FailureRoute.Fixer;
      case LocalVerifyingFileFamily.Jsdoc:
      case LocalVerifyingFileFamily.LintProgramFree:
      case LocalVerifyingFileFamily.Spelling:
        return FailureRoute.Verifier;
    }
  }

  static #routeOf({ family, fileFamily }: PendingCheck): FailureRoute {
    if (fileFamily !== undefined) {
      return MechanicalLoop.#fileRouteOf(fileFamily);
    }
    switch (family) {
      case CheckFamily.Build:
      case CheckFamily.Bundle:
      case CheckFamily.Command:
      case CheckFamily.LintBroad:
      case CheckFamily.Review:
      case CheckFamily.Suite:
      case CheckFamily.Test:
      case CheckFamily.Typecheck:
        return FailureRoute.Session;
      case CheckFamily.Lint:
      case CheckFamily.Prettier:
      case CheckFamily.Spelling:
      case CheckFamily.Static:
        return FailureRoute.Verifier;
    }
  }

  #fanOutOf(listed: readonly PendingCheck[]): readonly LeftOutCheck[] {
    if (this.#options.breadth.all) {
      return [];
    }
    const widening = listed.flatMap(check => this.#wideningOf(check) ?? []);
    return this.#narrowSet.value.size + new Set(widening.map(entry => entry.workspace)).size >
      FanOutWorkspaceLimit
      ? widening
      : [];
  }

  async #fixed(run: FailedCheckRun, attempts: number): Promise<MechanicalFailure | null> {
    if (attempts >= FixAttemptsBeforeAsk) {
      return { reason: FailureReason.FixedTwice, route: FailureRoute.Session, run };
    }
    if (await this.#options.steps.fix(run.check.id)) {
      return null;
    }
    return { reason: FailureReason.FixerLeft, route: FailureRoute.Verifier, run };
  }

  async #pass(state: LoopState): Promise<MechanicalOutcome> {
    const pending = this.#options.steps.pending();
    const leftOut = new Set(state.leftToCi.map(entry => entry.id));
    const runnable = pending.filter(check => check.runnable !== false && !leftOut.has(check.id));

    const outcomeOf = (stop: MechanicalStop): MechanicalOutcome =>
      MechanicalOutcome.of({
        awaitingReview: pending.flatMap(check => (check.runnable === false ? [check.id] : [])),
        leftToCi: state.leftToCi,
        stop,
      });

    if (runnable.length === 0) {
      return outcomeOf({ kind: MechanicalStopKind.Done });
    }
    if (state.passes >= MechanicalLoopPasses) {
      return outcomeOf({ kind: MechanicalStopKind.Bound, passes: state.passes });
    }
    const tier = Math.min(...runnable.map(check => FamilyTiers[check.family]));
    const listed = runnable.filter(check => FamilyTiers[check.family] === tier);
    const fanOut = this.#fanOutOf(listed);
    if (fanOut.length > 0) {
      switch (this.#options.fanOutPolicy) {
        case FanOutPolicy.Ask:
          return outcomeOf({
            kind: MechanicalStopKind.FanOut,
            narrowSet: [...this.#narrowSet.value],
            tier,
            widening: fanOut,
          });
        case FanOutPolicy.Narrow:
          return this.#pass({ ...state, leftToCi: [...state.leftToCi, ...fanOut] });
      }
    }
    const refusals = this.#options.steps.refusalsFor(listed.map(check => check.id));
    if (refusals.length > 0) {
      return outcomeOf({ kind: MechanicalStopKind.CheckIn, refusals });
    }
    const failed = (await this.#options.steps.run(listed)).filter(
      (run): run is FailedCheckRun => run.state === CheckRunState.Failed,
    );
    const failures = await this.#settle(failed, state.fixes);
    if (failures.length > 0) {
      return outcomeOf({ failures, kind: MechanicalStopKind.Failures });
    }
    return this.#pass({
      fixes: new Map([
        ...state.fixes,
        ...failed.map(({ check }) => [check.id, (state.fixes.get(check.id) ?? 0) + 1] as const),
      ]),
      leftToCi: state.leftToCi,
      passes: state.passes + 1,
    });
  }

  async #settle(
    failed: readonly FailedCheckRun[],
    fixes: ReadonlyMap<string, number>,
  ): Promise<readonly MechanicalFailure[]> {
    const failures: MechanicalFailure[] = [];
    for (const run of failed) {
      const failure = await this.#settleOne(run, fixes.get(run.check.id) ?? 0);
      if (failure !== null) {
        failures.push(failure);
      }
    }
    return failures;
  }

  async #settleOne(run: FailedCheckRun, attempts: number): Promise<MechanicalFailure | null> {
    const route = MechanicalLoop.#routeOf(run.check);
    switch (route) {
      case FailureRoute.Fixer:
        return this.#fixed(run, attempts);
      case FailureRoute.Session:
      case FailureRoute.Verifier:
        return { reason: FailureReason.Failed, route, run };
    }
  }

  #wideningOf({ family, id }: PendingCheck): LeftOutCheck | null {
    switch (family) {
      case CheckFamily.Build:
      case CheckFamily.Command:
      case CheckFamily.Lint:
      case CheckFamily.Prettier:
      case CheckFamily.Review:
      case CheckFamily.Spelling:
      case CheckFamily.Static:
      case CheckFamily.Suite:
      case CheckFamily.Test:
        return null;
      case CheckFamily.Bundle:
      case CheckFamily.LintBroad:
      case CheckFamily.Typecheck: {
        const workspace = id.slice(family.length + 1);
        return this.#narrowSet.value.has(workspace) || this.#options.breadth.included.has(id)
          ? null
          : { id, workspace };
      }
    }
  }

  public static of(options: MechanicalLoopOptions): MechanicalLoop {
    return new MechanicalLoop(options);
  }

  /**
   * Runs passes until no runnable check is pending or a stop is reached, and resolves to where the
   * loop stopped.
   */
  public run(): Promise<MechanicalOutcome> {
    return this.#pass({ fixes: new Map(), leftToCi: [], passes: 0 });
  }
}
