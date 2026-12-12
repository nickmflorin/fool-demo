import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

import { mainCheckoutOf, workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient } from '@tooling/github/client';

import { resolveDemoTargetOrExit } from '../../clients/fake-github.mts';
import { plantWith } from '../../trouble/plant.mts';
import { plantFailure } from '../planted-failure.mts';
import { GhCiGitHub, processShellOf } from '../process.mts';
import { CiStateFile, ciStatePathOf } from '../state.mts';
import { readWorkflow } from '../workflow.mts';

import { main } from './main.mts';

const ownCheckout = workTreeRootOf(process.cwd());

/* --github fake|simulated|real and --profile <name> choose real GitHub or the local fake. In fake
   mode the CI runs against the fake's sandbox, whose origin is the fake's bare remote, and every gh
   call reaches the gh stand-in through the environment the target sets. */
const target = resolveDemoTargetOrExit(process.argv.slice(2), {
  checkoutRoot: ownCheckout,
  mainCheckoutRoot: mainCheckoutOf(ownCheckout) ?? ownCheckout,
});

const { checkoutRoot, mainCheckoutRoot } = target;

// A profile named with --profile sets the pace of run and watch unless --pace is given.
const argv = [...target.argv];
if (
  target.pace !== null &&
  (argv[0] === 'run' || argv[0] === 'watch') &&
  !argv.some(arg => arg === '--pace' || arg.startsWith('--pace='))
) {
  argv.push('--pace', String(target.pace));
}

const origin = GitClient.at({ cwd: checkoutRoot }).getOriginGitHubRepository();

if (origin === null) {
  process.stderr.write('ci: the origin remote does not name a GitHub repository\n');
  process.exit(1);
}

const repository = `${origin.owner}/${origin.repository}`;

const temporaryDirectory = join(tmpdir(), 'larder-simulated-ci');

mkdirSync(temporaryDirectory, { recursive: true });

const state = CiStateFile.at(ciStatePathOf(mainCheckoutRoot));

/* eslint-disable-next-line larder/no-process-env -- the one read of the process environment, which
   this entry point hands to every process it starts. */
const environment = process.env;

const shell = processShellOf(environment);

const controller = new AbortController();

process.on('SIGINT', () => {
  controller.abort();
});

process.on('SIGTERM', () => {
  controller.abort();
});

process.exitCode = await main(argv, {
  buildRunEnvironment: emit => ({
    emit,
    github: GhCiGitHub.of(shell, checkoutRoot, repository),
    now: () => Date.now(),
    pullRequestUrl: number => `https://github.com/${repository}/pull/${number}`,
    root: checkoutRoot,
    shell,
    sleep: async (milliseconds, signal) => {
      await sleep(milliseconds, undefined, { signal });
    },
    state,
    temporaryDirectory,
  }),
  ciFailures: target.ciFailures,
  now: () => new Date(),
  plant: pullRequest =>
    plantFailure(pullRequest, {
      cwd: checkoutRoot,
      plant: plantWith(environment),
    }),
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
