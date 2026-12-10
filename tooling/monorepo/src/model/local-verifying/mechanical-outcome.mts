import type {
  FailedCheckRun,
  MechanicalFailure,
  MechanicalOutcomeData,
  MechanicalStop,
} from './types.mts';

import { FailureTailLines } from '../../config/local-verifying.mts';

import { FailureReasonLabels, FailureRouteLabels } from './constants.mts';
import { FailureRoute, MechanicalStopKind } from './types.mts';

/**
 * Reports where the mechanical loop stopped, and what it left to the session, the local-verifier,
 * the corpus review and CI.
 */
export class MechanicalOutcome {
  readonly #data: MechanicalOutcomeData;

  private constructor(data: MechanicalOutcomeData) {
    this.#data = data;
  }

  /**
   * The report as printed lines, the stop's lines first.
   */
  public get lines(): readonly string[] {
    return [
      ...MechanicalOutcome.#stopLinesOf(this.#data.stop),
      ...this.#data.leftToCi.map(
        ({ id, workspace }) =>
          `left to CI under narrow: ${id} (${workspace} is past the narrow set)`,
      ),
      ...this.#data.awaitingReview.map(id => `awaits the corpus review: ${id}`),
    ];
  }

  public get stop(): MechanicalStop {
    return this.#data.stop;
  }

  static #evidenceOf({ coverageGaps, failedSpecs, logText }: FailedCheckRun): string[] {
    return [
      ...(failedSpecs ?? []).map(spec => `  failing spec: ${spec}`),
      ...(coverageGaps ?? []).map(gap => `  uncovered: ${gap}`),
      ...(logText?.trimEnd().split('\n').slice(-FailureTailLines) ?? []).map(line => `    ${line}`),
    ];
  }

  static #failureLinesOf({ reason, route, run }: MechanicalFailure): string[] {
    const heading = [
      `${FailureRouteLabels[route]}: ${run.check.id}`,
      FailureReasonLabels[reason],
      ...(run.log === undefined ? [] : [`log ${run.log}`]),
    ].join(' · ');
    switch (route) {
      case FailureRoute.Session:
        return [heading, ...MechanicalOutcome.#evidenceOf(run)];
      case FailureRoute.Verifier:
        return [heading];
    }
  }

  static #stopLinesOf(stop: MechanicalStop): readonly string[] {
    switch (stop.kind) {
      case MechanicalStopKind.Bound:
        return [`decide: the loop stopped after ${stop.passes} passes without settling`];
      case MechanicalStopKind.CheckIn:
        return [
          'decide: a check-in stopped the loop before its next run:',
          ...stop.refusals.map(refusal => `  ${refusal}`),
          'answer with `continue <check id>` or `continue --time`, then run the command again',
        ];
      case MechanicalStopKind.Done:
        return ['nothing to decide: every check the loop could run passed or was fixed'];
      case MechanicalStopKind.Failures:
        return stop.failures.flatMap(failure => MechanicalOutcome.#failureLinesOf(failure));
      case MechanicalStopKind.FanOut:
        return [
          `decide: tier ${stop.tier} reaches past the narrow set, and the policy is ask`,
          `  narrow set: ${stop.narrowSet.join(', ') || 'none'}`,
          `  past it: ${[...new Set(stop.widening.map(entry => entry.workspace))].join(', ')}`,
          ...stop.widening.map(({ id }) => `  not run: ${id}`),
        ];
    }
  }

  public static of(data: MechanicalOutcomeData): MechanicalOutcome {
    return new MechanicalOutcome(data);
  }
}
