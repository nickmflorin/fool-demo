/**
 * Records, in the session's review procedure log, that a pull request's review claim was skipped
 * and why, opening a review there where none is in progress.
 *
 * Arguments:
 *
 * - `--pull-request <number>`: the pull request whose review claim was skipped
 * - `--reason <reason>`: why the claim was skipped, one of the reasons
 *   `ReviewClaimSkipReason` declares
 *
 * @example
 * yarn workspace @tooling/agents review-claim:skip --pull-request 1427 --reason self-mode
 */
import { DateTime } from 'luxon';

import { reviewProcedureLogOf } from '../../review-procedure-log.mts';

import { main } from './main.mts';

const SessionId = process.env.CLAUDE_CODE_SESSION_ID;

process.exitCode = main(process.argv.slice(2), {
  recordClaimSkipped: options => {
    if (SessionId === undefined || SessionId === '') {
      return false;
    }
    reviewProcedureLogOf(SessionId).recordClaimSkipped({
      ...options,
      startedAt: DateTime.now().toUTC().toISO(),
    });
    return true;
  },
});
