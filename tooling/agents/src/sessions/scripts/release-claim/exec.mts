/**
 * Releases the calling session's claim on the head branch of each pull request named, recording the
 * release in the primary checkout's store.
 *
 * Arguments:
 * - `<numbers...>`: the pull requests whose head branches are released.
 * - `--session <id>`: the id of the session releasing its claim, which is required and may not be
 *   empty.
 * - `--help`: prints the help text and exits 0 without running.
 *
 * @example
 * yarn workspace @tooling/agents sessions:release 1201 1202 --session "$CLAUDE_CODE_SESSION_ID"
 *
 * @example
 * yarn workspace @tooling/agents sessions:release --help
 */
import { DateTime } from 'luxon';
import { mainCheckoutOf, workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient, GitHubClient } from '@tooling/github/client';
import { ClaimReleases } from '@tooling/monorepo/model';

import { main } from './main.mts';

const CheckoutRoot = workTreeRootOf(process.cwd());

process.exitCode = main(process.argv.slice(2), {
  git: GitClient.at({ cwd: CheckoutRoot }),
  github: GitHubClient.at({ cwd: CheckoutRoot }),
  now: DateTime.utc(),
  releases: ClaimReleases.at(mainCheckoutOf(CheckoutRoot) ?? CheckoutRoot),
});
