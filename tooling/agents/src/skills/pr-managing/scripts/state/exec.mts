/**
 * Reports the state of each named pull request that the orchestrator schedules operations from.
 *
 * Arguments:
 *
 * - `<numbers...>`: the pull request numbers to report on.
 * - `--json`: prints the report as JSON.
 * - `--session <id>`: the id of the calling session, which is never counted as a holder.
 *
 * @example
 *   yarn workspace @tooling/agents pr-managing:state 1234 1235 --session your_session_id_here
 *
 * @example
 *   yarn workspace @tooling/agents pr-managing:state 1234 --json --session your_session_id_here
 */
import { homedir } from 'node:os';

import { DateTime } from 'luxon';
import { workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient, GitHubClient } from '@tooling/github/client';
import { LiveSessions, Repository } from '@tooling/monorepo/model';

import { main } from './main.mts';

const CheckoutRoot = workTreeRootOf(process.cwd());

process.exitCode = main(process.argv.slice(2), CheckoutRoot, {
  git: GitClient.at({ cwd: CheckoutRoot }),
  github: GitHubClient.at({ cwd: CheckoutRoot }),
  home: homedir(),
  now: DateTime.now(),
  readLiveSessions: home => LiveSessions.readFromCli({ home }),
  sessions: Repository.current(),
});
