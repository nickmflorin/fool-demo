/**
 * Prints the session ledger: every registered Claude session, newest first, with the checkout and
 * branch it is working in and how it stands.
 *
 * The ledger answers "who owns this branch" without messaging every session and waiting, and it
 * names the orphans, the sessions still running against a checkout that was removed underneath
 * them.
 *
 * Arguments:
 * - `--live`: lists only the sessions still working.
 * - `<branch>`: lists only the sessions on that branch.
 *
 * @example
 * yarn workspace @tooling/agents sessions
 *
 * @example
 * yarn workspace @tooling/agents sessions --live
 *
 * @example
 * yarn workspace @tooling/agents sessions chore/scripts-into-tooling
 */
import { stdout } from '@larder/node-lib/output/stdout';
import { touchedFilesOf } from '@tooling/github/checkouts';

import { readSessions } from '../../records.mts';

import { sessionListing } from './listing.mts';

try {
  const lines = sessionListing({
    args: process.argv.slice(2),
    sessions: readSessions(),
    touchedCount: sessionId => touchedFilesOf({ session_id: sessionId }).size,
  });
  stdout.write(lines.join('\n'));
} catch (error) {
  stdout.error(`The sessions script failed: ${String(error)}`);
  process.exitCode = 1;
}
