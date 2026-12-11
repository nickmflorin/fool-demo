import { DateTime } from 'luxon';
import { mainCheckoutOf } from '@tooling/github/checkouts';
import type { HookOutcome } from '@tooling/lib/claude-hooks';
import { field, stringField } from '@tooling/lib/claude-hooks';
import {
  ActivityLog,
  activityRecordOf,
  hookRunRecordOf,
} from '@tooling/monorepo/model/run-recording';

/**
 * Defines one hook's run as the hook runner hands it over to be recorded.
 */
export interface RecordedHookRun {
  readonly checkoutRoot: string;
  readonly hook: string;
  readonly outcome: HookOutcome;
  readonly payload: unknown;
}

interface HeldGate {
  readonly file: string;
  readonly rules: readonly string[];
}

const activityLogOf = (checkoutRoot: string): ActivityLog =>
  ActivityLog.at({ primaryCheckoutRoot: mainCheckoutOf(checkoutRoot) ?? checkoutRoot });

const heldGateOf = async ({
  outcome,
  payload,
}: Pick<RecordedHookRun, 'outcome' | 'payload'>): Promise<HeldGate | null> => {
  if (
    outcome === null ||
    !('permissionDecision' in outcome) ||
    outcome.permissionDecision !== 'deny'
  ) {
    return null;
  }
  const { RuleHoldingDenialKinds, WriteGateDenialReader } =
    await import('../../../rules/hooks/write-scope-reminder/denial-reader.mts');
  const denial = WriteGateDenialReader.denialsIn(outcome.permissionDecisionReason).find(
    ({ kind }) => RuleHoldingDenialKinds.has(kind),
  );
  return denial === undefined
    ? null
    : {
        file: stringField(field(payload, 'tool_input'), 'file_path') ?? denial.target,
        rules: denial.rules,
      };
};

/**
 * Appends a hook payload's activity record to the log of the run being recorded.
 */
export const recordActivity = (payload: unknown, checkoutRoot: string): void => {
  const record = activityRecordOf(payload, DateTime.utc().toISO());
  if (record !== null) {
    activityLogOf(checkoutRoot).append(record);
  }
};

/**
 * Appends what one hook answered to the log of the run being recorded, with the rules a write-gate
 * denial holds the write on.
 */
export const recordHookRun = async ({
  checkoutRoot,
  hook,
  outcome,
  payload,
}: RecordedHookRun): Promise<void> => {
  const record = hookRunRecordOf({
    at: DateTime.utc().toISO(),
    gate: await heldGateOf({ outcome, payload }),
    hook,
    outcome,
    payload,
  });
  if (record !== null) {
    activityLogOf(checkoutRoot).append(record);
  }
};
