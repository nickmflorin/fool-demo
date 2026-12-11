import { exitStatusOf } from '@larder/node-lib/cli';
import { CiRun } from '@tooling/monorepo/model';

import type { BaseCiArguments, BaseCiEnvironment } from './types.mts';

import { parseBaseCiArguments } from './arguments.mts';

const MillisecondsPerSecond = 1000;

const MillisecondsPerMinute = 60_000;

const ReadFailedStatus = 1;

const NotSucceededStatus = 3;

const awaitRun = async (
  { budgetMinutes, intervalSeconds, sha }: BaseCiArguments,
  { github, now, output, wait }: BaseCiEnvironment,
): Promise<0 | 1 | 3> => {
  const deadline = now() + budgetMinutes * MillisecondsPerMinute;

  const poll = async (): Promise<0 | 1 | 3> => {
    const read = github.getCiRuns({ commit: sha });
    if (read.error !== undefined) {
      output.error(`base CI read failed: ${read.error.message}`);
      return ReadFailedStatus;
    }
    // <--- DEMO ONLY ---> simulated CI reports commit statuses on pull requests and never on main,
    // so a repository where GitHub Actions has no run on main has no base CI to wait on.
    if (read.data.length === 0) {
      const mainRuns = github.getCiRuns({ branch: 'main' });
      if (mainRuns.error === undefined && mainRuns.data.length === 0) {
        output.log('no GitHub Actions run on main: the simulated CI judges pull requests only');
        return 0;
      }
    }
    const run = CiRun.latestCompleted(read.data);
    if (run !== null) {
      output.log(run.line);
      return run.isSuccess ? 0 : NotSucceededStatus;
    }
    if (now() >= deadline) {
      output.error(`watch budget reached after ${budgetMinutes} minutes`);
      return NotSucceededStatus;
    }
    await wait(intervalSeconds * MillisecondsPerSecond);
    return poll();
  };
  return poll();
};

export const main = async (
  argv: readonly string[],
  environment: BaseCiEnvironment,
): Promise<0 | 1 | 2 | 3> => {
  const parsed = parseBaseCiArguments(argv);
  if (parsed.error !== undefined) {
    return exitStatusOf(parsed.error, {
      error: text => environment.output.error(text),
      out: text => environment.output.log(text),
    });
  }
  return awaitRun(parsed.data, environment);
};
