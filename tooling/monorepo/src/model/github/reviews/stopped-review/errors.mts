import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import { StoppedReviewResumeFailure } from './constants.mts';

/**
 * Defines the configuration of a {@link StoppedReviewNotStoppedError}.
 */
export interface StoppedReviewNotStoppedErrorConfig extends ToolingErrorConfig {
  /**
   * The number of the pull request whose review has no reader owed.
   */
  readonly pullRequest: number;
}

/**
 * An extension of {@link ToolingError} that reports a review with no reader owed, which therefore
 * did not stop.
 */
export class StoppedReviewNotStoppedError extends ToolingError<StoppedReviewNotStoppedErrorConfig> {
  protected describe(): string {
    return (
      `Every reader of the review of pull request #${this.config.pullRequest} is covered and ` +
      'reported, so the review is not stopped.'
    );
  }
}

/**
 * Defines the configuration of a {@link StoppedReviewUnknownReaderError}.
 */
export interface StoppedReviewUnknownReaderErrorConfig extends ToolingErrorConfig {
  /**
   * The names the caller gave that are no reader of the review.
   */
  readonly names: readonly string[];
  /**
   * The number of the pull request whose review lists no reader of those names.
   */
  readonly pullRequest: number;
}

/**
 * An extension of {@link ToolingError} that reports readers named as failed that the review does
 * not list.
 */
export class StoppedReviewUnknownReaderError extends ToolingError<StoppedReviewUnknownReaderErrorConfig> {
  protected describe(): string {
    return (
      `The review of pull request #${this.config.pullRequest} lists no reader named ` +
      `${this.config.names.join(', ')}, so none of them can be owed.`
    );
  }
}

/**
 * Defines the configuration of a {@link StoppedReviewUnreadableError}.
 */
export interface StoppedReviewUnreadableErrorConfig extends ToolingErrorConfig {
  /**
   * The record or reader file of the stopped review that could not be read.
   */
  readonly path: string;
}

/**
 * An extension of {@link ToolingError} that reports a stopped review whose record or reader file
 * could not be read.
 */
export class StoppedReviewUnreadableError extends ToolingError<StoppedReviewUnreadableErrorConfig> {
  protected describe(): string {
    return `The stopped review at ${this.config.path} could not be read.`;
  }
}

/**
 * Defines the configuration of a {@link StoppedReviewUnwritableError}.
 */
export interface StoppedReviewUnwritableErrorConfig extends ToolingErrorConfig {
  /**
   * The file of the stopped review that could not be written.
   */
  readonly path: string;
}

/**
 * An extension of {@link ToolingError} that reports a file of a stopped review that could not be
 * written.
 */
export class StoppedReviewUnwritableError extends ToolingError<StoppedReviewUnwritableErrorConfig> {
  protected describe(): string {
    return `The stopped review could not write ${this.config.path}.`;
  }
}

/**
 * Defines the configuration of a {@link StoppedReviewResumeError}, for each failure that refuses
 * to resume a stopped review.
 */
export type StoppedReviewResumeErrorConfig = ToolingErrorConfig &
  (
    | {
        /**
         * The pull request's current head.
         */
        readonly liveHead: string;
        readonly path?: never;
        /**
         * The head the stopped review was pinned to.
         */
        readonly pinnedHead: string;
        readonly reason: typeof StoppedReviewResumeFailure.HeadMoved;
      }
    | {
        readonly liveHead?: never;
        /**
         * The plan file of a corpus the stopped review planned, which is gone.
         */
        readonly path: string;
        readonly pinnedHead?: never;
        readonly reason: typeof StoppedReviewResumeFailure.CorpusMissing;
      }
  );

/**
 * An extension of {@link ToolingError} that refuses to resume a stopped review whose pinned head
 * moved or whose plan file is gone.
 */
export class StoppedReviewResumeError extends ToolingError<StoppedReviewResumeErrorConfig> {
  /**
   * The failure that refused to resume the stopped review.
   */
  public get reason(): StoppedReviewResumeFailure {
    return this.config.reason;
  }

  protected describe(): string {
    switch (this.config.reason) {
      case StoppedReviewResumeFailure.CorpusMissing:
        return (
          `The stopped review's plan file ${this.config.path} is gone, so the review starts ` +
          'again as a new round.'
        );
      case StoppedReviewResumeFailure.HeadMoved:
        return (
          `The pull request's head moved from ${this.config.pinnedHead} to ` +
          `${this.config.liveHead}, so the review starts again as a new round.`
        );
    }
  }
}
