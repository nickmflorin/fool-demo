import type { GitHubClient } from '@tooling/github/client';
import type { Result } from '@tooling/lib/errors';
import type { IReviewProcedureLog } from '@tooling/monorepo/model';

import type { DateTime } from 'luxon';

/**
 * Defines the arguments the resume command is run with.
 */
export interface ResumeReviewArguments {
  /**
   * The directory the stopped review wrote its record and plan files to, as it was typed.
   */
  readonly directory: string;
  readonly pullRequest: number;
}

/**
 * Defines the pull request whose live head is read, with the GitHub access and the origin remote
 * the read goes through.
 */
export interface LiveHeadOfOptions extends Pick<ResumeReviewEnvironment, 'gitHub' | 'originUrl'> {
  readonly pullRequest: number;
}

/**
 * Defines what the resume command reads beyond its arguments.
 */
export interface ResumeReviewEnvironment {
  readonly gitHub: {
    readonly getPullRequestSummary: (
      coordinates: Parameters<GitHubClient['getPullRequestSummary']>[0],
    ) => Result<{ readonly headSha: string }, Error>;
  };
  /**
   * The review procedure log of a session, which the resumption is recorded in.
   */
  readonly logOf: (sessionId: string) => Pick<IReviewProcedureLog, 'recordResumed'>;
  /**
   * The moment recorded as the start of the resumed review.
   */
  readonly now: DateTime<true>;
  /**
   * The URL of the origin remote, null where the checkout has none.
   */
  readonly originUrl: null | string;
  /**
   * The id of the session running the command, undefined where the environment carries none.
   */
  readonly sessionId: string | undefined;
  /**
   * The directory the command was run from, which a relative `<directory>` resolves against.
   */
  readonly workingDirectory: string;
}
