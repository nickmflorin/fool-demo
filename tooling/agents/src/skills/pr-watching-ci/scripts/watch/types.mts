import type { IGitClient, IGitHubClient } from '@tooling/github/client';
import type { WatchEndCondition } from '@tooling/monorepo/model';

export interface WatchArguments {
  readonly budgetMinutes: number;
  readonly firstEvent: boolean;
  readonly intervalSeconds: number;
  readonly pullRequests: readonly number[];
  readonly until: WatchEndCondition;
}

export interface WatchEnvironment {
  readonly git: Pick<IGitClient, 'fetchOriginRefs' | 'getOriginUrl' | 'trialMerge'>;
  readonly github: Pick<IGitHubClient, 'getPullRequestStatus'>;
  readonly now: () => number;
  readonly sleep: (milliseconds: number) => Promise<void>;
}
