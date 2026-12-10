import type { IGitClient, IGitHubClient } from '@tooling/github/client';
import type { GitHubRepository } from '@tooling/monorepo/model';

/**
 * Defines the GitHub reads the merge feedback gate makes.
 */
export type MergeFeedbackGateGitHub = Pick<
  IGitHubClient,
  'getPullRequestFeedback' | 'getPullRequestNumber' | 'getReviewThreads'
>;

/**
 * Defines what the merge feedback gate runs on.
 *
 * Git and GitHub are read at the tool call's working directory, because `gh` fills the `{owner}`
 * and `{repo}` placeholders of a request from the repository of the directory it runs in.
 */
export interface MergeFeedbackGateEnvironment {
  readonly gitAt: (cwd: string) => Pick<IGitClient, 'getOriginUrl'>;
  readonly gitHubAt: (cwd: string) => MergeFeedbackGateGitHub;
}

/**
 * Defines what the gate reads one merge's pull request and its feedback through.
 */
export interface MergeReadOptions {
  readonly gitHub: MergeFeedbackGateGitHub;
  readonly origin: GitHubRepository | null;
}
