import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { DateTime } from 'luxon';
import { mainCheckoutOf } from '@tooling/github/checkouts';
import type { HookOutcome } from '@tooling/lib/claude-hooks';
import { field, stringField } from '@tooling/lib/claude-hooks';
import { AskedQuestions, AutopilotSession } from '@tooling/monorepo/model';

import {
  ActivityLog,
  activityRecordOf,
  ActivityRecordType,
  hookRunRecordOf,
} from '../model/index.mts';
import type { CodeEventRecordBody } from '../model/index.mts';

const AutopilotHookId = 'autopilot-answers';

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
    await import('@tooling/agents/rules/denial-reader');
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
  if (hook === AutopilotHookId) {
    recordAutopilot(
      activityLogOf(checkoutRoot),
      { checkoutRoot, outcome, payload },
      DateTime.utc().toISO(),
    );
  }
};

/**
 * Appends the decisions and the parked questions an autopilot answer made, read from the hook's run
 * the way the autopilot hook itself reads them.
 */
const recordAutopilot = (
  log: ActivityLog,
  { checkoutRoot, outcome, payload }: Omit<RecordedHookRun, 'hook'>,
  at: string,
): void => {
  const primaryCheckoutRoot = mainCheckoutOf(checkoutRoot) ?? checkoutRoot;
  const session = stringField(payload, 'session_id') ?? '';
  const state = AutopilotSession.at({ primaryCheckoutRoot, sessionId: session }).read();
  const input = field(payload, 'tool_input');
  const asked = state === null ? null : AskedQuestions.read(input, state.takeovers);
  if (asked === null) {
    return;
  }
  const actor = { agentId: null, agentType: null, at, session };
  if (stringField(payload, 'hook_event_name') === 'PostToolUse') {
    const given = field(input, 'answers') ?? field(field(payload, 'tool_response'), 'answers');
    for (const { question, recommended, refusal } of asked.verdicts) {
      if (
        refusal === null &&
        recommended !== null &&
        stringField(given, question) === recommended
      ) {
        log.append({ ...actor, chosen: recommended, question, type: ActivityRecordType.Decision });
      }
    }
    return;
  }
  if (
    outcome === null ||
    !('permissionDecision' in outcome) ||
    outcome.permissionDecision !== 'deny'
  ) {
    return;
  }
  for (const { pullRequests, question, refusal } of asked.verdicts) {
    if (refusal !== null) {
      log.append({
        ...actor,
        pullRequests,
        question,
        reason: refusal,
        type: ActivityRecordType.Parked,
      });
    }
  }
};

const troubleErrorLogOf = (primaryCheckoutRoot: string): string =>
  join(primaryCheckoutRoot, 'demo', '.trouble', 'errors.log');

/**
 * Notes a failure of the trouble tap, which the hook runner would otherwise swallow.
 */
const noteTroubleFailure = (primaryCheckoutRoot: string, error: unknown): void => {
  try {
    mkdirSync(join(primaryCheckoutRoot, 'demo', '.trouble'), { recursive: true });
    appendFileSync(
      troubleErrorLogOf(primaryCheckoutRoot),
      `${DateTime.utc().toISO()} ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
    );
  } catch {
    // Nowhere left to note it.
  }
};

const appendCodeEvents = (
  log: ActivityLog,
  payload: unknown,
  events: readonly CodeEventRecordBody[],
): void => {
  const session = stringField(payload, 'session_id') ?? '';
  const at = DateTime.utc().toISO();
  for (const event of events) {
    log.append({
      agentId: event.agentId,
      agentType: stringField(payload, 'agent_type') ?? null,
      at,
      event,
      session,
      type: ActivityRecordType.Code,
    });
  }
};

/**
 * Hands one hook's run to the trouble tap, which plants a defect after a write where the injector
 * is on, and appends the code-generation events it derives while a run is recorded.
 */
export const recordCodeGeneration = async (
  { checkoutRoot, hook, outcome, payload }: RecordedHookRun,
  recording: boolean,
): Promise<void> => {
  const primaryCheckoutRoot = mainCheckoutOf(checkoutRoot) ?? checkoutRoot;
  try {
    const { observeHookRun } = await import('../../trouble/hook-tap.mts');
    const events = observeHookRun(
      { checkoutRoot, hook, mainCheckoutRoot: primaryCheckoutRoot, outcome, payload },
      { env: process.env },
    );
    if (recording) {
      appendCodeEvents(activityLogOf(checkoutRoot), payload, events);
    }
  } catch (error) {
    noteTroubleFailure(primaryCheckoutRoot, error);
  }
};

/**
 * Appends the code-generation events of a `git commit` or a `git push` while a run is recorded.
 */
export const recordShellCodeGeneration = async (
  payload: unknown,
  checkoutRoot: string,
): Promise<void> => {
  const primaryCheckoutRoot = mainCheckoutOf(checkoutRoot) ?? checkoutRoot;
  try {
    const { observeShell } = await import('../../trouble/hook-tap.mts');
    const events = observeShell(payload, { checkoutRoot, mainCheckoutRoot: primaryCheckoutRoot });
    appendCodeEvents(activityLogOf(checkoutRoot), payload, events);
  } catch (error) {
    noteTroubleFailure(primaryCheckoutRoot, error);
  }
};
