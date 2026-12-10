import type { IGitClient } from '@tooling/github/client';
import type {
  DraftFilter,
  IPullRequestStreamSurveyGit,
  PullRequestStreamSurveyOptions,
  StackedPullRequestEntry,
  StreamOutcome,
} from '@tooling/monorepo/model';

/**
 * Defines one row of the report, a stacked pull request's entry whose stream carries the outcome
 * its sessions were classified into, as the claim of a current outcome where the stream is current.
 */
export type StreamSessionRow = StackedPullRequestEntry<StreamOutcome>;

export interface StreamSessionsArguments {
  readonly author?: string;
  readonly base?: string;
  readonly drafts: DraftFilter;
  readonly exclude: readonly number[];
  readonly json: boolean;
  readonly live: readonly string[];
  readonly numbers: readonly number[];
  readonly projects?: string;
  readonly session: string;
}

/**
 * Defines the git operations the stream-sessions report asks of a checkout.
 */
export type StreamSessionsGit = IPullRequestStreamSurveyGit & Pick<IGitClient, 'getCommitsBehind'>;

export interface StreamSessionsEnvironment extends Pick<
  PullRequestStreamSurveyOptions,
  'client' | 'home' | 'now' | 'readLiveSessions' | 'repository'
> {
  readonly git: StreamSessionsGit;
}
