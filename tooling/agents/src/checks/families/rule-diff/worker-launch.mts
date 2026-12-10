import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { messageOf } from '@larder/node-lib/errors';
import type { RuleDiffWorkerLauncher } from '@tooling/monorepo/model';

const RuleDiffWorkerEntry = fileURLToPath(
  new URL('../../scripts/rule-diff-worker/exec.mts', import.meta.url),
);

export const reportStartFailure = (error: unknown): void => {
  const reason = messageOf(error);
  process.stderr.write(`check-runner could not start the rule-diff worker: ${reason}\n`);
};

export const launchRuleDiffWorker: RuleDiffWorkerLauncher = ({ env, files, root }) => {
  const worker = spawn(process.execPath, [RuleDiffWorkerEntry, root, ...files], {
    cwd: root,
    detached: true,
    env,
    stdio: 'ignore',
  });
  worker.on('error', reportStartFailure);
  worker.unref();
  return worker.pid !== undefined;
};
