/**
 * Records, drops or shows the status of the pull requests an orchestrating session is working on.
 *
 * Arguments:
 *
 * - `<action>`: `record`, `drop` or `show`.
 * - `--session <id>`: the orchestrating session whose status file is used.
 * - `--pull-request <number>`: the pull request recorded or dropped, or under `implement` the
 *   issue, which no pull request has yet.
 * - `--issue <number>`: the issue the work closes, kept from the last record when omitted.
 * - `--title <title>`: the pull request's title, kept from the last record when omitted.
 * - `--operation <operation>`: the operation the pull request is under.
 * - `--step <step>`: the step of that operation the pull request has reached.
 * - `--queue <position>`: the pull request's position in the queue, omitted once it runs.
 * - `--writer <name>`: the writer working on the pull request, omitted for none.
 * - `--event <text>`: the event being recorded.
 *
 * @example
 *   yarn workspace @tooling/agents pr-managing:status record --session your_session_id_here \
 *     --pull-request 1234 --title 'Export orders' --operation rebase --step rebasing \
 *     --queue 2 --writer writer-1 --event 'rebase started'
 *
 * @example
 *   yarn workspace @tooling/agents pr-managing:status drop --session your_session_id_here \
 *     --pull-request 1234
 *
 * @example
 *   yarn workspace @tooling/agents pr-managing:status show --session your_session_id_here
 */
import { DateTime } from 'luxon';
import { mainCheckoutOf, workTreeRootOf } from '@tooling/github/checkouts';

import { main } from './main.mts';

const CheckoutRoot = workTreeRootOf(process.cwd());

process.exitCode = main(process.argv.slice(2), {
  now: DateTime.utc(),
  primaryCheckoutRoot: mainCheckoutOf(CheckoutRoot) ?? CheckoutRoot,
});
