import type { IGitClient, IGitHubClient } from '@tooling/github/client';
import type { IPullRequestFootprintsGit } from '@tooling/monorepo/model';

/**
 * Defines the command line of the overlap command, as parsed.
 */
export interface OverlapArguments {
  /**
   * Whether the report prints as JSON rather than text.
   */
  readonly json: boolean;
  /**
   * The numbers of the pull requests to compare.
   */
  readonly numbers: readonly number[];
}

/**
 * Defines the git and GitHub clients the overlap command reads through.
 */
export interface OverlapEnvironment {
  readonly git: IPullRequestFootprintsGit & Pick<IGitClient, 'getOriginUrl'>;
  readonly github: Pick<IGitHubClient, 'getPullRequestStatus' | 'getReviewThreads'>;
}
