import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { OriginRemoteDefect, PullRequestStateRead } from './constants.mts';

import { OriginRemoteDefectMessages, PullRequestStateReadWords } from './constants.mts';

/**
 * Defines the pull requests a {@link PullRequestsNotOpenError} reports.
 */
export interface PullRequestsNotOpenErrorConfig extends ToolingErrorConfig {
  /**
   * The numbers no open pull request has.
   */
  readonly numbers: readonly number[];
}

/**
 * An extension of {@link ToolingError} that reports pull request numbers no open pull request has.
 */
export class PullRequestsNotOpenError extends ToolingError<PullRequestsNotOpenErrorConfig> {
  protected describe(): string {
    return `No open pull request has the number ${this.config.numbers
      .map(number => `#${number}`)
      .join(', ')}.`;
  }
}

/**
 * Defines the defect an {@link OriginRemoteError} reports.
 */
export interface OriginRemoteErrorConfig extends ToolingErrorConfig {
  readonly defect: OriginRemoteDefect;
}

/**
 * An extension of {@link ToolingError} that reports a checkout whose origin remote is missing or
 * names no GitHub repository.
 */
export class OriginRemoteError extends ToolingError<OriginRemoteErrorConfig> {
  protected describe(): string {
    return OriginRemoteDefectMessages[this.config.defect];
  }
}

/**
 * Defines the pull request and the read a {@link PullRequestStateReadError} reports.
 */
export interface PullRequestStateReadErrorConfig extends ToolingErrorConfig {
  readonly number: number;
  /**
   * The read of the pull request that failed.
   */
  readonly read: PullRequestStateRead;
}

/**
 * An extension of {@link ToolingError} that reports a pull request whose status or review threads
 * could not be read.
 */
export class PullRequestStateReadError extends ToolingError<PullRequestStateReadErrorConfig> {
  protected describe(): string {
    return (
      `Could not read the ${PullRequestStateReadWords[this.config.read]} of pull request ` +
      `#${this.config.number}.`
    );
  }
}
