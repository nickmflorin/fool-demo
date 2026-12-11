// <--- DEMO ONLY ---> autopilot: answers AskUserQuestion during an unattended run
/**
 * Starts, shows or stops autopilot for a session: the state the `autopilot-answers` hook reads
 * before it answers a question with its recommended option.
 *
 * Arguments:
 *
 * - `<action>`: `start`, `show` or `stop`.
 * - `--session <id>`: the session autopilot is started, shown or stopped for.
 * - `--takeover <pull request>`: with `start`, a pull request of another author the kickoff named
 *   a takeover of, repeatable.
 *
 * @example
 *   yarn workspace @tooling/agents autopilot start --session your_session_id_here --takeover 12
 *
 * @example
 *   yarn workspace @tooling/agents autopilot show --session your_session_id_here
 *
 * @example
 *   yarn workspace @tooling/agents autopilot stop --session your_session_id_here
 */
import { DateTime } from 'luxon';
import { mainCheckoutOf, workTreeRootOf } from '@tooling/github/checkouts';

import { main } from './main.mts';

const CheckoutRoot = workTreeRootOf(process.cwd());

process.exitCode = main(process.argv.slice(2), {
  now: DateTime.utc(),
  primaryCheckoutRoot: mainCheckoutOf(CheckoutRoot) ?? CheckoutRoot,
});
