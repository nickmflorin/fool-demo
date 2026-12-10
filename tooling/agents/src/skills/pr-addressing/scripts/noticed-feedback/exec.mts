/**
 * Prints the unanswered review feedback on a pull request the viewer opened, grouped by origin
 * under the policy `feedback` sets for each, the `never` groups included. A pull request
 * another author opened prints nothing.
 *
 * The exit status is 0 where the groups print, 1 where the origin remote names no GitHub repository
 * or a GitHub read fails, and 2 where the arguments are bad. A ledger that cannot be read is noted
 * on stderr and the read goes on without it.
 *
 * Arguments:
 * - `<number>`: names the pull request whose unanswered feedback is grouped.
 * - `--json`: prints the groups as one JSON document rather than as lines.
 *
 * @example yarn workspace @tooling/agents pr-addressing:noticed-feedback 1234
 *
 * @example yarn workspace @tooling/agents pr-addressing:noticed-feedback 1234 --json
 */
import { mainCheckoutOf, workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient, GitHubClient } from '@tooling/github/client';
import { Repository } from '@tooling/monorepo/model';
import { ReviewLedger } from '@tooling/monorepo/model/github/reviews/ledger';

import { main } from './main.mts';

const root = workTreeRootOf(process.cwd());

process.exitCode = main(process.argv.slice(2), {
  git: GitClient.at({ cwd: root }),
  github: GitHubClient.at({ cwd: root }),
  readLedger: key => ReviewLedger.readForOrUnreadable({ checkoutRoot: root, key }),
  settings: await Repository.at(root).prWorkflow({
    env: process.env,
    mainCheckoutRoot: mainCheckoutOf(root),
  }),
});
