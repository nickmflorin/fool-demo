/**
 * Plans the requested pull request operations over the state of their pull requests, placing
 * each unit to start now, to queue, as held by another session or as refused.
 *
 * Arguments:
 *
 * - `--unit <number:operation>`: plans the unit, repeatable, in the order the units start.
 * - `--running <keys>`: counts the comma separated units, and under a pool the readers, as
 *   already running, repeatable.
 * - `--done <keys>`: counts the comma separated units, and under a pool the readers, as already
 *   done, repeatable.
 * - `--plan <entries>`: names each pull request's corpus plan, as `<number>:<file>` pairs.
 * - `--run-plan <file>`: names the corpus plan written for the whole run, in place of `--plan`.
 * - `--reviews`: prints the review view of the plan in place of the whole plan.
 * - `--stack <lower:upper>`: names a pull request stacked on the one below it, repeatable.
 * - `--takeover <number>`: schedules the writing units of a pull request taken over, repeatable.
 * - `--parallel <mode>`: sets the run's parallel mode: `auto`, `sessions`, `agents` or `pool`.
 * - `--max-subagents <count>`: sets the run's subagent cap.
 * - `--max-sessions <count>`: sets the run's session cap.
 * - `--session <id>`: names the calling session, which is never counted as a holder.
 * - `--json`: prints the plan as JSON.
 *
 * @example
 *   yarn workspace @tooling/agents pr-managing:plan --unit 1234:rebase --unit 1234:address \
 *     --running 1235:review --done 1236:review --stack 1234:1237 --takeover 1237 \
 *     --session your_session_id_here
 *
 * @example
 *   yarn workspace @tooling/agents pr-managing:review-plan --unit 1234:review \
 *     --plan 1234:rules-plan.json --parallel agents --max-subagents 8 --max-sessions 2 \
 *     --json --session your_session_id_here
 *
 * @example
 *   yarn workspace @tooling/agents pr-managing:plan --unit 1234:review --reviews \
 *     --run-plan run-plan.json --session your_session_id_here
 */
import { homedir } from 'node:os';

import { DateTime } from 'luxon';
import { workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient, GitHubClient } from '@tooling/github/client';
import { LiveSessions, Repository } from '@tooling/monorepo/model';

import { loadCheckoutReviewPresets } from '../../../../rules/index.mts';

import { main } from './main.mts';

const CheckoutRoot = workTreeRootOf(process.cwd());

process.exitCode = await main(process.argv.slice(2), CheckoutRoot, {
  git: GitClient.at({ cwd: CheckoutRoot }),
  github: GitHubClient.at({ cwd: CheckoutRoot }),
  harnessSubagentCap: process.env.CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS,
  home: homedir(),
  loadConfig: () => loadCheckoutReviewPresets({ env: process.env, root: CheckoutRoot }),
  now: DateTime.now(),
  readLiveSessions: home => LiveSessions.readFromCli({ home }),
  sessions: Repository.current(),
});
