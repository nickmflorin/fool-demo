import type { IGitClient, IGitHubClient } from '@tooling/github/client';

export interface MergeGateArguments {
  readonly admin: boolean;
  readonly after: null | number;
  readonly pullRequest: number;
}

export interface MergeGateEnvironment {
  readonly git: Pick<IGitClient, 'getOriginUrl'>;
  readonly github: Pick<
    IGitHubClient,
    'getCiRuns' | 'getPullRequestFeedback' | 'getPullRequestStatus' | 'getReviewThreads'
  >;
}
