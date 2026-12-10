/**
 * Prints a pull request's review feedback as one JSON inventory, holding its items, the ids of the
 * unanswered ones, its notes and the items it skipped.
 *
 * The exit status is 0 even where items are unanswered, 1 where the origin remote or a GitHub read
 * cannot be resolved, and 2 where the arguments are bad. A ledger that cannot be read is noted on
 * stderr and the collection goes on without it.
 *
 * Arguments:
 * - `--pull-request <number>`: names the pull request whose feedback is collected, and is required.
 *
 * @example yarn workspace @tooling/agents collect-feedback --pull-request 1234
 */
import { workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient, GitHubClient } from '@tooling/github/client';
import { ReviewLedger } from '@tooling/monorepo/model/github/reviews/ledger';

import { main } from './main.mts';

const root = workTreeRootOf(process.cwd());

process.exitCode = main(process.argv.slice(2), {
  git: GitClient.at({ cwd: root }),
  github: GitHubClient.at({ cwd: root }),
  readLedger: key => ReviewLedger.readForOrUnreadable({ checkoutRoot: root, key }),
});
