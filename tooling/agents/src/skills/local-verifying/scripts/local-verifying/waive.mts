import { stdout } from '@larder/node-lib/output/stdout';
import { CheckFamily } from '@tooling/monorepo/config/local-verifying';

import type { CheckAtBase, Session, SessionCheckout } from './types.mts';

import { lastCheckRunFailed, stateOf } from './records.mts';
import { CheckState } from './types.mts';

/**
 * Defines the usage line of the `waive` command.
 */
export const WaiveUsage =
  'usage: waive <check id> --reason "<why the change cannot affect the check>"';

/**
 * Defines, for each check state, the reason a check in it cannot be waived or run over named specs,
 * or null where the state alone does not refuse it.
 */
export const JudgmentCallRefusals = {
  [CheckState.Fail]: 'it failed, so it is fixed and run again',
  [CheckState.LeftToCi]: 'it is left to CI, which runs it',
  [CheckState.Never]: null,
  [CheckState.Pass]: 'it has already passed',
  [CheckState.Stale]: null,
  [CheckState.Unavailable]: 'it cannot run here, which status already reports',
  [CheckState.Waived]: null,
} as const satisfies Record<CheckState, null | string>;

/**
 * Defines the checkout {@link judgmentCallRefusalOf} reads a check's state in, and the wording it
 * refuses with.
 */
export interface JudgmentCallRefusalOfOptions {
  /**
   * The refusal given where the check's state allows a judgment call but its last run failed.
   */
  readonly failedRunRefusal: string;
  readonly session: SessionCheckout;
}

/**
 * Reads the reason a planned check cannot be waived or run over named specs, or null where it can.
 */
export const judgmentCallRefusalOf = (
  check: CheckAtBase,
  { failedRunRefusal, session }: JudgmentCallRefusalOfOptions,
): null | string =>
  JudgmentCallRefusals[stateOf(session, check)] ??
  (lastCheckRunFailed(session.root, check) ? failedRunRefusal : null);

/**
 * Defines a request to leave one planned check unrun on judgment.
 */
export interface WaiveRequest {
  readonly id: string;
  readonly reason: string;
}

/**
 * Waives one planned check on judgment, recording the reason against the check's current
 * fingerprint and base.
 *
 * @param {WaiveRequest} request The check to waive and the reason.
 * @param {Session} session The session whose plan holds the check.
 *
 * @returns {0 | 2} Zero where the waiver is recorded, and 2 where the check is refused.
 */
export const waiveCheck = ({ id, reason }: WaiveRequest, session: Session): 0 | 2 => {
  const { plan } = session.planned.current();
  const check = plan.checks.find(candidate => candidate.id === id);
  if (check === undefined) {
    stdout.error(
      `${WaiveUsage}\nno ${id} in the plan for this state; pass the flags status was given`,
    );
    return 2;
  }
  if (check.family === CheckFamily.Build) {
    stdout.error(`cannot waive ${id}: the next check that needs its library builds it anyway`);
    return 2;
  }
  const refusal = judgmentCallRefusalOf(check, {
    failedRunRefusal: 'its last run failed, so it is run again until it passes',
    session,
  });
  if (refusal !== null) {
    stdout.error(`cannot waive ${id}: ${refusal}`);
    return 2;
  }
  const waiver = session.repository.checkWaivers.grant({
    at: new Date().toISOString(),
    base: check.base,
    fingerprint: check.fingerprint,
    id,
    reason,
  });
  stdout.success(
    `waived ${waiver.id} (${waiver.reason}), bound to fingerprint ${waiver.fingerprint}`,
  );
  return 0;
};
