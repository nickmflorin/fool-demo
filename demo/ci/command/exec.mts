import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

import { mainCheckoutOf, workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient } from '@tooling/github/client';

import { GhCiGitHub, ProcessShell } from '../process.mts';
import { CiStateFile, StateFileName } from '../state.mts';
import { readWorkflow } from '../workflow.mts';

import { main } from './main.mts';

const checkoutRoot = workTreeRootOf(process.cwd());

const mainCheckoutRoot = mainCheckoutOf(checkoutRoot) ?? checkoutRoot;

const origin = GitClient.at({ cwd: checkoutRoot }).getOriginGitHubRepository();

if (origin === null) {
  process.stderr.write('ci: the origin remote does not name a GitHub repository\n');
  process.exit(1);
}

const repository = `${origin.owner}/${origin.repository}`;

const temporaryDirectory = join(tmpdir(), 'larder-simulated-ci');

mkdirSync(temporaryDirectory, { recursive: true });

const state = CiStateFile.at(join(mainCheckoutRoot, 'demo', '.ci', StateFileName));

const controller = new AbortController();

process.on('SIGINT', () => {
  controller.abort();
});

process.on('SIGTERM', () => {
  controller.abort();
});

process.exitCode = await main(process.argv.slice(2), {
  buildRunEnvironment: emit => ({
    emit,
    github: GhCiGitHub.of(ProcessShell, checkoutRoot, repository),
    now: () => Date.now(),
    pullRequestUrl: number => `https://github.com/${repository}/pull/${number}`,
    root: checkoutRoot,
    shell: ProcessShell,
    sleep: async (milliseconds, signal) => {
      await sleep(milliseconds, undefined, { signal });
    },
    state,
    temporaryDirectory,
  }),
  now: () => new Date(),
  readWorkflow: () => readWorkflow(checkoutRoot),
  signal: controller.signal,
  state,
  writeError: text => {
    process.stderr.write(`${text}\n`);
  },
  writeOutput: text => {
    process.stdout.write(`${text}\n`);
  },
});
