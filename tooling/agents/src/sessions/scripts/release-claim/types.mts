import type { IGitClient, IGitHubClient } from '@tooling/github/client';
import type { ClaimReleases } from '@tooling/monorepo/model';

import type { DateTime } from 'luxon';

/**
 * Defines the release-claim command line, as its parser reads it.
 */
export interface ReleaseClaimArguments {
  readonly pullRequests: readonly number[];
  readonly session: string;
}

/**
 * Defines what the release-claim command runs on.
 */
export interface ReleaseClaimEnvironment {
  readonly git: Pick<IGitClient, 'getOriginUrl'>;
  readonly github: Pick<IGitHubClient, 'getPullRequestHeadBranch'>;
  readonly now: DateTime<true>;
  readonly releases: Pick<ClaimReleases, 'record'>;
}

/**
 * Defines one branch the release-claim command releases the session's claim on.
 */
export interface ReleasedBranch {
  readonly branch: string;
  readonly pullRequest: number;
}
