import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

/**
 * Defines the detail an {@link OpenPullRequestsError} reports.
 */
export interface OpenPullRequestsErrorConfig extends ToolingErrorConfig {
  /**
   * The reason the pull requests could not be read, appended to the error's message.
   */
  readonly detail: string;
}

/**
 * An extension of {@link ToolingError} that reports open pull requests that could not be read,
 * because their listing could not be run or parsed or may have been truncated at its limit, or
 * because the login of the author to list, named or signed in, is empty or could not be read.
 */
export class OpenPullRequestsError extends ToolingError<OpenPullRequestsErrorConfig> {
  protected describe(): string {
    return `Could not read the open pull requests: ${this.config.detail}`;
  }
}

/**
 * An extension of {@link ToolingError} that reports a fetch from the origin remote that failed.
 */
export class OriginFetchError extends ToolingError {
  protected describe(): string {
    return 'git fetch origin --prune failed';
  }
}

/**
 * Defines the detail a {@link PullRequestFilesReadError} reports.
 */
export interface PullRequestFilesReadErrorConfig extends ToolingErrorConfig {
  /**
   * The reason the read failed.
   */
  readonly detail: string;
  /**
   * The number of the pull request whose read failed, or null where the fetch failed before any
   * pull request was read.
   */
  readonly pullRequest: null | number;
}

/**
 * An extension of {@link ToolingError} that reports a pull request's changed files or review
 * threads that could not be read.
 */
export class PullRequestFilesReadError extends ToolingError<PullRequestFilesReadErrorConfig> {
  protected describe(): string {
    return this.config.pullRequest === null
      ? this.config.detail
      : `#${this.config.pullRequest}: ${this.config.detail}`;
  }
}

/**
 * Defines the detail a {@link ReReviewReadError} reports.
 */
export interface ReReviewReadErrorConfig extends ToolingErrorConfig {
  /**
   * The reason the survey could not be read.
   */
  readonly detail: string;
  /**
   * The number of the pull request whose read failed, or null where the failure came before any
   * pull request was read.
   */
  readonly pullRequest: null | number;
}

/**
 * An extension of {@link ToolingError} that reports a re-review survey that could not be read.
 */
export class ReReviewReadError extends ToolingError<ReReviewReadErrorConfig> {
  protected describe(): string {
    return this.config.pullRequest === null
      ? this.config.detail
      : `#${this.config.pullRequest}: ${this.config.detail}`;
  }
}

/**
 * Defines the pull requests a {@link StackCycleError} reports.
 */
export interface StackCycleErrorConfig extends ToolingErrorConfig {
  /**
   * The numbers of the pull requests whose base links form the cycle.
   */
  readonly numbers: readonly number[];
}

/**
 * An extension of {@link ToolingError} that reports pull requests whose base links form a cycle,
 * so that no stream can start from them.
 */
export class StackCycleError extends ToolingError<StackCycleErrorConfig> {
  protected describe(): string {
    return `The base links of pull requests ${this.config.numbers
      .map(number => `#${number}`)
      .join(', ')} form a cycle, so no stream can start from them.`;
  }
}
