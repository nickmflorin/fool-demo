import type { IGitClient } from '@tooling/github/client';
import type {
  DraftFilter,
  IPullRequestStreamSurveyGit,
  PullRequestAuthorSelection,
  PullRequestOperation,
  PullRequestStreamSurveyOptions,
  StreamMemberRole,
  StreamOutcome,
} from '@tooling/monorepo/model';

export interface StreamsAuthorFlags {
  readonly anyAuthor?: boolean;
  readonly author?: string;
  readonly numbers: readonly number[];
}

/**
 * Defines the arguments and options the streams command reads from its command line.
 */
export interface StreamsArguments {
  readonly authors: PullRequestAuthorSelection;
  readonly base?: string;
  readonly drafts: DraftFilter;
  readonly exclude: readonly number[];
  readonly json: boolean;
  readonly live: readonly string[];
  readonly numbers: readonly number[];
  readonly operation?: PullRequestOperation;
  readonly projects?: string;
  readonly session: string;
}

/**
 * Defines the git operations the streams command asks of the checkout.
 */
export type StreamsGit = IPullRequestStreamSurveyGit & Pick<IGitClient, 'getCommitsBehind'>;

/**
 * Defines the process inputs the streams command takes as arguments rather than resolving itself.
 */
export interface StreamsEnvironment extends Pick<
  PullRequestStreamSurveyOptions,
  'client' | 'home' | 'now' | 'readLiveSessions' | 'repository'
> {
  readonly git: StreamsGit;
}

/**
 * Describes one pull request of a stream as the streams report prints it, with its role in the
 * operation and its owner.
 */
export interface StreamReportPullRequest {
  readonly author: string;
  readonly behind: null | number;
  readonly branch: string;
  readonly draft: boolean;
  readonly headSha: string;
  readonly number: number;
  readonly owner: null | string;
  readonly role: StreamMemberRole;
  readonly title: string;
  readonly worktree: null | string;
}

/**
 * Describes one stream as the streams command prints it, whether as a table or as JSON.
 */
export interface StreamReport {
  readonly base: string;
  readonly bottom: number;
  readonly outcome: StreamOutcome;
  readonly pullRequests: readonly StreamReportPullRequest[];
}
