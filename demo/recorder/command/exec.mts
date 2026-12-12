/**
 * Records a run as one JSON Lines file of events for the terminal dashboard, from the activity the
 * hooks append while it runs, the status board, the coordination ledgers, the live sessions and
 * GitHub. `run` records until it is interrupted or `stop` is run, `stop` ends the recording in
 * progress, and `status` says whether one is.
 *
 * Arguments:
 *
 * - `<action>`: `run`, `stop` or `status`.
 * - `--scenario <name>`: the name the run is recorded under.
 * - `--session <id>`: the session that conducts the run, else the first a hook reports.
 * - `--out <path>`: the file the events are written to, else one under the store.
 * - `--agent-cap <count>`: the cap on running agents the run was started with.
 * - `--teammate <login>`: the GitHub login of the second developer of the run.
 * - `--product <name>`: the name of the product the run works on.
 *
 * @example
 *   yarn workspace @larder/demo record run --scenario dry-run --session your_session_id_here
 *
 * @example
 *   yarn workspace @larder/demo record stop
 */
import { homedir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';

import { DateTime } from 'luxon';
import { mainCheckoutOf, workTreeRootOf } from '@tooling/github/checkouts';
import { LiveSessions } from '@tooling/monorepo/model';

import { resolveDemoTargetOrExit } from '../../clients/fake-github.mts';
import { DemoGitHubClient } from '../../clients/github.mts';

import { main } from './main.mts';

const OwnCheckout = workTreeRootOf(process.cwd());

/* --github fake|simulated|real and --profile <name>: in fake mode the recording reads the fake
   GitHub, and the store of the sessions working in the fake's sandbox. */
const Target = resolveDemoTargetOrExit(process.argv.slice(2), {
  checkoutRoot: OwnCheckout,
  mainCheckoutRoot: mainCheckoutOf(OwnCheckout) ?? OwnCheckout,
});
const Interrupted = new AbortController();

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    Interrupted.abort();
  });
}

process.exitCode = await main(Target.argv, {
  github: DemoGitHubClient.at({ cwd: Target.checkoutRoot, runner: Target.runner }),
  isAlive: pid => {
    try {
      return process.kill(pid, 0);
    } catch {
      return false;
    }
  },
  now: () => DateTime.utc(),
  pid: process.pid,
  primaryCheckoutRoot: Target.mainCheckoutRoot,
  readSessions: () =>
    LiveSessions.readFromCli({ home: homedir(), includeCompleted: true }).data?.all ?? [],
  signal: Interrupted.signal,
  wait: async milliseconds => {
    await sleep(milliseconds);
  },
});
