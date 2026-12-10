/**
 * Clears the quarantine marker a pull request's review ledger carries once a corrupt ledger file
 * has been moved aside, printing as JSON the path the marker named, or null where there was none.
 *
 * Run it only after checking on the pull request which reviews, replies and comments are already
 * posted. While the marker stands, a write the ledger records nothing of is refused, since the
 * record of earlier posts went aside with the corrupt file.
 *
 * Arguments:
 *
 * - `--pull-request <number>`: names the pull request whose marker is cleared.
 * - `--confirmed-on-github`: confirms that the check on the pull request has been made.
 * - `--repository <owner/name>`: names the repository, in place of the one the origin remote names.
 *
 * @example
 * yarn workspace @tooling/agents clear-ledger-quarantine --pull-request 12 --confirmed-on-github
 */
import { join } from 'node:path';

import { DateTime } from 'luxon';
import { workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient } from '@tooling/github/client';
import { Paths } from '@tooling/monorepo/config/paths';
import { DiskLedgerStore, isProcessAlive } from '@tooling/monorepo/model/github/reviews/ledger';

import { main } from './main.mts';

const root = workTreeRootOf(process.cwd());
const now = (): DateTime => DateTime.utc();

process.exitCode = main(process.argv.slice(2), {
  git: GitClient.at({ cwd: root }),
  ledger: {
    now,
    sessionId: process.env.CLAUDE_CODE_SESSION_ID ?? `clear-ledger-quarantine-${process.pid}`,
    store: DiskLedgerStore.at(join(root, Paths.store.data.path), {
      isProcessAlive,
      now,
      processId: process.pid,
    }),
  },
});
