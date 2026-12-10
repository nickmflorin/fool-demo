import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import type { HookOutcome } from '@tooling/lib/claude-hooks';

import { recordStopHold } from '../../stop-report.mts';

const UnchangedHold =
  'check-runner (at-stop) still holds the turn on the findings it reported last: nothing has ' +
  'changed since, so they are not repeated.';

const holdRepeats = (sessionId: string, reason: string | undefined): boolean => {
  try {
    return recordStopHold(sessionId, reason);
  } catch (error) {
    stdout.warn(`The check-runner hook could not save its Stop hold: ${messageOf(error)}`);
    return false;
  }
};

/**
 * Answers a `Stop` pass's output, swapping a hold the session was already given word for word for a
 * one-line note and recording the hold otherwise.
 *
 * @param {string} sessionId The session id, as the hook payload carries it.
 * @param {HookOutcome} output What the pass would answer.
 *
 * @returns {HookOutcome} The output, or the note where it repeats the last hold.
 */
export const answerStopHold = (sessionId: string, output: HookOutcome): HookOutcome => {
  const reason = output !== null && 'decision' in output ? output.reason : undefined;
  return holdRepeats(sessionId, reason) ? { decision: 'block', reason: UnchangedHold } : output;
};
