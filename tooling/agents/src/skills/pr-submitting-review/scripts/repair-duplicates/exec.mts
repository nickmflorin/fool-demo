/**
 * Repairs the duplicate posts on one pull request: it edits the repeated rows out of a review's
 * body, deletes the repeated comments and rewrites the repeated reviews and comments that cannot be
 * deleted to a pointer at the copy kept.
 *
 * Arguments:
 *
 * - `--pull-request <number>`: names the pull request whose duplicate posts are repaired. It is
 *   required.
 * - `--repository <owner/name>`: names the repository, in place of the one the origin remote names.
 * - `--dry-run`: prints the plan, makes no write and exits 0.
 *
 * The exit status is 0 where every repair succeeded or was only reported, 1 where the repository
 * could not be resolved or a read or a repair failed, and 2 for a usage error.
 *
 * @example
 * yarn workspace @tooling/agents repair-duplicates --pull-request 123
 *
 * @example
 * yarn workspace @tooling/agents repair-duplicates --pull-request 123 --dry-run
 *
 * @example
 * yarn workspace @tooling/agents repair-duplicates --pull-request 123 --repository owner/name
 */
import { join } from 'node:path';

import { DateTime } from 'luxon';
import { workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient, GitHubClient } from '@tooling/github/client';
import { Paths } from '@tooling/monorepo/config/paths';
import { DiskLedgerStore, isProcessAlive } from '@tooling/monorepo/model/github/reviews/ledger';
import { PostingRoute, ReviewPostingRoute } from '@tooling/monorepo/model/github/reviews/posting';
import { GitHubWriteCooldown } from '@tooling/monorepo/model/github/write-cooldown';

import { main } from './main.mts';

const CheckoutRoot = workTreeRootOf(process.cwd());
const now = (): DateTime => DateTime.utc();
const GitHub = GitHubClient.at({
  cooldown: GitHubWriteCooldown.at({ checkoutRoot: CheckoutRoot, now }),
  cwd: CheckoutRoot,
});
const RouteOptions = {
  client: GitHub,
  cwd: CheckoutRoot,
  ledger: {
    now,
    sessionId: process.env.CLAUDE_CODE_SESSION_ID ?? `repair-duplicates-${process.pid}`,
    store: DiskLedgerStore.at(join(CheckoutRoot, Paths.store.data.path), {
      isProcessAlive,
      now,
      processId: process.pid,
    }),
  },
};

process.exitCode = main(process.argv.slice(2), {
  checkoutRoot: CheckoutRoot,
  commentRoute: PostingRoute.at(RouteOptions),
  git: GitClient.at({ cwd: CheckoutRoot }),
  github: GitHub,
  reviewRoute: ReviewPostingRoute.at(RouteOptions),
});
