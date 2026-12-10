import { tmpdir } from 'node:os';

import { stdout } from '@larder/node-lib/output/stdout';
import { ancestorsOf, listProcesses, signalProcess } from '@tooling/lib/processes';

import { Repository } from '../../../model/index.mts';

import {
  claimDevServer,
  refusalMessage,
  ReplaceVariable,
  socketPathFor,
  waitForRelease,
} from './holder.mts';
import { superviseDevServer } from './supervise.mts';

const LockDirectoryVariable = 'LARDER_DEV_LOCK_DIR';

const OrphanPollMs = 2000;

const ReplaceTimeoutMs = 10_000;

const ReplacePollMs = 200;

const StopGraceMs = 5000;

const StopPollMs = 100;

/* istanbul ignore next -- the process shell: it reads the real repository or process and
   reports a verdict the process exits with, and the verdict itself is what the exports above
   decide, covered directly. Remove this when the shell grows logic of its own. */
/**
 * Runs the named app's dev server as the only one for that app, or refuses while another runs.
 *
 * @returns {Promise<number>}
 *   The exit status: the dev server's own once it ends, 1 where another dev server holds the app's
 *   lock, and 2 where the arguments are incomplete.
 */
export const main = async (): Promise<number> => {
  const args = process.argv.slice(2);
  const workspaceName = args.at(0);
  const command = args.slice(1);
  if (workspaceName === undefined || command.length === 0) {
    stdout.error('Usage: dev:guard <workspace> <command> [arguments…]');
    return 2;
  }
  const workspace = Repository.current().findWorkspace({ name: workspaceName });
  if (workspace === null) {
    throw new TypeError(`No workspace is named "${workspaceName}".`);
  }
  const socketPath = socketPathFor(workspaceName, {
    directory: process.env[LockDirectoryVariable] ?? tmpdir(),
  });
  const self = { directory: workspace.directory, pid: process.pid };

  let claim = await claimDevServer(socketPath, self);
  if (claim.holder !== undefined && process.env[ReplaceVariable] === '1') {
    signalProcess(claim.holder.pid, 'SIGTERM');
    await waitForRelease(socketPath, { pollMs: ReplacePollMs, timeoutMs: ReplaceTimeoutMs });
    claim = await claimDevServer(socketPath, self);
  }
  if (claim.holder !== undefined) {
    stdout.error(refusalMessage(workspaceName, claim.holder), { trailingNewline: false });
    return 1;
  }
  const supervision = await superviseDevServer(claim.server, {
    ancestors: ancestorsOf(listProcesses(), process.pid),
    command: ['yarn', 'exec', ...command],
    directory: workspace.directory,
    pollMs: OrphanPollMs,
    stop: { graceMs: StopGraceMs, pollMs: StopPollMs },
  });
  for (const signal of ['SIGHUP', 'SIGINT', 'SIGTERM'] as const) {
    process.on(signal, supervision.stop);
  }
  return supervision.exited;
};
