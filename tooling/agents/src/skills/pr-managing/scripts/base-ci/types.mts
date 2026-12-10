import type { Output } from '@larder/node-lib/cli';
import type { IGitHubClient } from '@tooling/github/client';

export interface BaseCiArguments {
  readonly budgetMinutes: number;
  readonly intervalSeconds: number;
  readonly sha: string;
}

export interface BaseCiEnvironment {
  readonly github: Pick<IGitHubClient, 'getCiRuns'>;
  readonly now: () => number;
  readonly output: Output;
  readonly wait: (milliseconds: number) => Promise<void>;
}
