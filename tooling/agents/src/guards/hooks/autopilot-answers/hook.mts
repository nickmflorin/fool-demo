import { DateTime } from 'luxon';
import { mainCheckoutOf } from '@tooling/github/checkouts';
import type { Hook } from '@tooling/lib/claude-hooks';
import { denial, field, stringField } from '@tooling/lib/claude-hooks';
import { AutopilotAnsweredTool } from '@tooling/monorepo/config/autopilot';
import {
  ActivityLog,
  ActivityRecordType,
  AskedQuestions,
  AutopilotSession,
} from '@tooling/monorepo/model';

const AnsweredReason =
  'Autopilot answered this call with the recommended option of each question. Act on each ' +
  'answer as chosen by autopilot, never as decided by the developer.';

/**
 * Answers an `AskUserQuestion` call of a session that runs under autopilot with the recommended
 * option of each question, or denies the call where it leaves a question unanswered.
 *
 * At `PostToolUse` it records the answers the call returned with, so an answer is recorded only
 * once the dialog was really answered by it.
 */
export const hook: Hook = (payload, { checkoutRoot, session }) => {
  if (stringField(payload, 'tool_name') !== AutopilotAnsweredTool) {
    return null;
  }
  const primaryCheckoutRoot = mainCheckoutOf(checkoutRoot) ?? checkoutRoot;
  const autopilot = AutopilotSession.at({ primaryCheckoutRoot, sessionId: session });
  const state = autopilot.read();
  const input = field(payload, 'tool_input');
  const asked = state === null ? null : AskedQuestions.read(input, state.takeovers);
  if (asked === null) {
    return null;
  }
  const at = DateTime.utc().toISO();
  const activity = ActivityLog.at({ primaryCheckoutRoot });
  const actor = { agentId: null, agentType: null, at, session };
  if (stringField(payload, 'hook_event_name') === 'PostToolUse') {
    const given = field(input, 'answers') ?? field(field(payload, 'tool_response'), 'answers');
    const decisions = asked.verdicts.flatMap(({ question, recommended, refusal }) =>
      refusal === null && recommended !== null && stringField(given, question) === recommended
        ? [{ at, chosen: recommended, question }]
        : [],
    );
    autopilot.record(decisions);
    for (const { chosen, question } of decisions) {
      activity.append({ ...actor, chosen, question, type: ActivityRecordType.Decision });
    }
    return null;
  }
  if (asked.isAnswered) {
    return {
      hookEventName: 'PreToolUse',
      permissionDecision: 'allow',
      permissionDecisionReason: AnsweredReason,
      updatedInput: { ...(input as Readonly<Record<string, unknown>>), answers: asked.answers },
    };
  }
  const parked = autopilot.park(
    asked.verdicts.flatMap(({ pullRequests, question, recommended, refusal }) =>
      refusal === null ? [] : [{ at, pullRequests, question, reason: refusal, recommended }],
    ),
  );
  for (const { pullRequests, question, reason } of parked.data ?? []) {
    activity.append({ ...actor, pullRequests, question, reason, type: ActivityRecordType.Parked });
  }
  return denial(asked.refusal);
};
