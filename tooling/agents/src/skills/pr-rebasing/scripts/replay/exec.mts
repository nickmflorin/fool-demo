/**
 * Decides how a pull request is rebased and, where a trial merge onto its base is clean, replays
 * its branch onto the base and pushes it.
 *
 * Arguments:
 *
 * - `<number>`: the pull request whose rebase is decided.
 * - `--session <id>`: the id of the calling session, which is never counted as a holder.
 * - `--old-base <ref>`: the commit the branch was cut from, where the base's history was rewritten
 *   since.
 * - `--json`: prints the decision and the replay as JSON.
 * - `--dry-run`: decides the route and replays nothing.
 * - `--approved`: replays where the setting the rebase is decided under, `afterPush.conflicts` or
 *   `afterPush.stacked.rebase`, is `ask` and the developer said yes.
 * - `--stacked`: rebases a pull request whose base branch was pushed, under
 *   `afterPush.stacked.rebase`, where it is behind its base rather than only where it conflicts.
 *
 * @example
 * yarn workspace @tooling/agents pr-rebasing:replay 1234 --session "$CLAUDE_CODE_SESSION_ID"
 *
 * @example
 * yarn workspace @tooling/agents pr-rebasing:replay 1234 --session "$CLAUDE_CODE_SESSION_ID" \
 *   --old-base 4f2c1ab --json --dry-run
 *
 * @example
 * yarn workspace @tooling/agents pr-rebasing:replay 1234 --session "$CLAUDE_CODE_SESSION_ID" \
 *   --approved
 *
 * @example
 * yarn workspace @tooling/agents pr-rebasing:replay 1234 --session "$CLAUDE_CODE_SESSION_ID" \
 *   --stacked
 */
import { homedir } from 'node:os';

import { DateTime } from 'luxon';
import { mainCheckoutOf, workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient, GitHubClient } from '@tooling/github/client';
import { LiveSessions, Repository } from '@tooling/monorepo/model';

import { main } from './main.mts';

const CheckoutRoot = workTreeRootOf(process.cwd());
const CheckoutRepository = Repository.at(CheckoutRoot);
const PrimaryCheckoutRoot = mainCheckoutOf(CheckoutRoot) ?? CheckoutRoot;

process.exitCode = main(process.argv.slice(2), {
  git: GitClient.at({ cwd: CheckoutRoot }),
  github: GitHubClient.at({ cwd: CheckoutRoot }),
  home: homedir(),
  now: DateTime.now(),
  output: console,
  primaryCheckoutRoot: PrimaryCheckoutRoot,
  readLiveSessions: home => LiveSessions.readFromCli({ home }),
  root: CheckoutRoot,
  sessions: CheckoutRepository,
  settings: await CheckoutRepository.prWorkflow({
    env: process.env,
    mainCheckoutRoot: mainCheckoutOf(CheckoutRoot),
  }),
});
