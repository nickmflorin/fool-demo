/**
 * Reports who works each stream of open pull requests: its pull requests, whether each is work for
 * the operation or context, how far each branch is behind its base, and the session that holds
 * each pull request and the stream, so the caller knows whether to start, send or hold.
 *
 * Arguments:
 *
 * - `[numbers...]`: the pull request numbers to report on, whatever their author, where each
 *   named number's stream is reported
 * - `--operation <name>`: the operation the named pull requests are for, which decides which of a
 *   stream's pull requests are work and which are context, and which leaves only the named ones
 *   as work where it is left out
 * - `--exclude <numbers>`: a comma separated list of pull request numbers to leave out
 * - `--draft`: keeps only draft pull requests
 * - `--no-draft`: keeps only pull requests that are not drafts
 * - `--author <name>`: the author whose pull requests are selected when no numbers are named
 * - `--any-author`: every open pull request, whatever its author
 * - `--base <ref>`: keeps only the pull requests based on this ref
 * - `--session <id>`: the id of the calling session, which is never counted as a holder, and which
 *   is required
 * - `--live <ids>`: a comma separated list of live session ids, used in place of reading
 *   `claude agents --json`
 * - `--projects <path>`: the Claude Code projects directory to read sessions from
 * - `--json`: print the report as JSON
 *
 * Where no author is given and no numbers are named, the signed-in user's pull requests are
 * selected. Where no numbers are named, `--base`, `--draft` and `--no-draft` narrow the selected
 * pull requests before they are stacked.
 *
 * Where numbers are named, those filters judge only the named pull requests and never cut a named
 * pull request's stack, so its whole stream is reported, members the filter would reject included.
 * The run fails with exit status 1 where a filter rejects a named pull request that `--exclude`
 * does not name.
 *
 * @example
 * yarn workspace @tooling/agents pr-managing:streams --session "$CLAUDE_CODE_SESSION_ID"
 *
 * @example
 * yarn workspace @tooling/agents pr-managing:streams 123 456 --exclude 789 --session abc123 --json
 *
 * @example
 * yarn workspace @tooling/agents pr-managing:streams --any-author --no-draft --base main \
 *   --session abc123
 *
 * @example
 * yarn workspace @tooling/agents pr-managing:streams 123 --operation rebase --session abc123
 *
 * @example
 * yarn workspace @tooling/agents pr-managing:streams --author alice --draft --session abc123
 *
 * @example
 * yarn workspace @tooling/agents pr-managing:streams --session abc123 --live def456,ghi789 \
 *   --projects ~/.claude/projects
 */
import { homedir } from 'node:os';

import { DateTime } from 'luxon';
import { workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient, GitHubClient } from '@tooling/github/client';
import { LiveSessions, Repository } from '@tooling/monorepo/model';

import { main } from './main.mts';

const CheckoutRoot = workTreeRootOf(process.cwd());

process.exitCode = main(process.argv.slice(2), CheckoutRoot, {
  client: GitHubClient.at({ cwd: CheckoutRoot }),
  git: GitClient.at({ cwd: CheckoutRoot }),
  home: homedir(),
  now: DateTime.now(),
  readLiveSessions: home => LiveSessions.readFromCli({ home }),
  repository: Repository.current(),
});
