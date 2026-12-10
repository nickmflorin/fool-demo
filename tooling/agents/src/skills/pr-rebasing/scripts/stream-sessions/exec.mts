/**
 * Reports, for each of the author's stacked open pull requests, how far it is behind its base and,
 * where its stream is behind, the sessions found working on that stream.
 *
 * Arguments:
 * - `[numbers...]`: the pull request numbers to report on.
 * - `--author <name>`: the author whose pull requests are read, where it is not the signed-in user.
 * - `--base <ref>`: reports only the pull requests based on this ref.
 * - `--draft`: reports only draft pull requests.
 * - `--no-draft`: reports only pull requests that are not drafts.
 * - `--exclude <numbers>`: a comma separated list of pull request numbers to leave out.
 * - `--json`: prints the report as JSON.
 * - `--live <ids>`: a comma separated list of live session ids, which overrides the list
 *   `claude agents --json` reports. The calling session is still excluded, and the report names
 *   sessions by id.
 * - `--projects <path>`: the Claude Code projects directory to read sessions from.
 * - `--session <id>`: the calling session's id, which is required and never counted as another
 *   holder.
 * - `--help`: prints the help text and exits 0 without running.
 *
 * @example
 * yarn workspace @tooling/agents pr-rebasing:streams --draft --exclude 1201,1202 --json \
 *   --session 7c9e6679-7425-40de-944b-e07fc1f90ae7
 *
 * @example
 * yarn workspace @tooling/agents pr-rebasing:streams --author sam-devlin --base main --no-draft \
 *   --session 7c9e6679-7425-40de-944b-e07fc1f90ae7 1203
 *
 * @example
 * yarn workspace @tooling/agents pr-rebasing:streams --live 0b8f2a64-31de-4c52-9a7e-5d1c6e4b7f90 \
 *   --session 7c9e6679-7425-40de-944b-e07fc1f90ae7
 *
 * @example
 * yarn workspace @tooling/agents pr-rebasing:streams --projects ~/.claude/projects \
 *   --session 7c9e6679-7425-40de-944b-e07fc1f90ae7
 *
 * @example
 * yarn workspace @tooling/agents pr-rebasing:streams --session 7c9e6679-7425-40de-944b-e07fc1f90ae7
 *
 * @example
 * yarn workspace @tooling/agents pr-rebasing:streams --help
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
