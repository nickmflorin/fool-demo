import { DateTime } from 'luxon';
import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { NotStartedErrorCode } from './constants.mts';
import type { CommandFailure, PostedCommentError } from './types.mts';
import type { Timestamp } from '../reviews/ledger/index.mts';

import { NotFoundHttpStatus } from './constants.mts';

const UnreadableResponseOpening = 'GitHub answered with a response that could not be read';

/**
 * Defines what an {@link UnreadableResponseError} reports about the response it could not read.
 */
export interface UnreadableResponseErrorConfig extends ToolingErrorConfig {
  /**
   * The reason the response could not be read.
   */
  readonly detail: string;
}

/**
 * An extension of {@link ToolingError} that reports a response from GitHub that could not be read.
 */
export class UnreadableResponseError extends ToolingError<UnreadableResponseErrorConfig> {
  protected describe(): string {
    return `${UnreadableResponseOpening}: ${this.config.detail}`;
  }
}

/**
 * Defines what a {@link CommandNotStartedError} reports about the command that could not start.
 */
export interface CommandNotStartedErrorConfig extends ToolingErrorConfig {
  readonly cause: CommandFailure;
  readonly code: NotStartedErrorCode;
}

/**
 * An extension of {@link ToolingError} that reports a `gh` command that could not be started, so
 * the request never reached GitHub and a write may be retried.
 */
export class CommandNotStartedError extends ToolingError<CommandNotStartedErrorConfig> {
  protected describe(): string {
    return `gh could not be started (${this.config.code}), so the request never reached GitHub.`;
  }
}

/**
 * Describes the rate limit GitHub reported on a refused write, with the wait it stated.
 *
 * GitHub states the wait in a `retry-after` header, and a rate limit that is exhausted states its
 * end instead as an epoch time in an `x-ratelimit-reset` header, so a refusal may carry either or
 * neither. A write sent before the wait ends lengthens the block.
 */
export interface GitHubRateLimit {
  /**
   * The UTC epoch second at which GitHub's `x-ratelimit-reset` header said the exhausted rate limit
   * resets, or null where the refusal stated no exhausted rate limit.
   */
  readonly resetsAtEpochSeconds: null | number;
  /**
   * The seconds GitHub's `retry-after` header asked for before the next write, or null where the
   * refusal carried no such number.
   */
  readonly retryAfterSeconds: null | number;
}

/**
 * Defines what a {@link GitHubRefusedError} reports about the write GitHub refused.
 */
export interface GitHubRefusedErrorConfig extends ToolingErrorConfig {
  readonly cause: CommandFailure;
  readonly httpStatus: number;
  /**
   * The rate limit the refusal reports, or null where the refusal is neither a 403 or a 429 whose
   * reason names a rate limit nor a response whose body names one.
   */
  readonly rateLimit: GitHubRateLimit | null;
  /**
   * The reason GitHub gave for the refusal, or an empty string where none could be read.
   */
  readonly reason: string;
}

/**
 * An extension of {@link ToolingError} that reports a comment write GitHub refused, with the wait
 * or the reset time GitHub stated where the refusal names one.
 *
 * A refusal is a 4xx status, or a response whose body names a rate limit in its errors or its
 * message, which GitHub can answer with status 200. A 5xx is not one, because it can arrive after
 * GitHub created the comment, so a refused write is known not to have been carried out and may be
 * retried.
 */
export class GitHubRefusedError extends ToolingError<GitHubRefusedErrorConfig> {
  public get httpStatus(): number {
    return this.config.httpStatus;
  }

  /**
   * The verdict that GitHub refused the request because what it names does not exist.
   */
  public get isNotFound(): boolean {
    return this.config.httpStatus === NotFoundHttpStatus;
  }

  public get rateLimit(): GitHubRateLimit | null {
    return this.config.rateLimit;
  }

  protected describe(): string {
    const refusal =
      this.config.reason === ''
        ? `GitHub refused the write (HTTP ${this.config.httpStatus}).`
        : `GitHub refused the write (HTTP ${this.config.httpStatus}): ${this.config.reason}.`;
    const retryAfterSeconds = this.config.rateLimit?.retryAfterSeconds ?? null;
    if (retryAfterSeconds !== null) {
      return `${refusal} GitHub asks for ${retryAfterSeconds} seconds before the next write.`;
    }
    const resetsAtEpochSeconds = this.config.rateLimit?.resetsAtEpochSeconds ?? null;
    if (resetsAtEpochSeconds === null) {
      return refusal;
    }
    const resumesAt = DateTime.fromSeconds(resetsAtEpochSeconds, { zone: 'utc' }).toISO();
    return resumesAt === null ? refusal : `${refusal} Writes can resume at ${resumesAt}.`;
  }
}

/**
 * Defines what a {@link WriteCooldownError} reports about the block that held a write back.
 */
export interface WriteCooldownErrorConfig extends ToolingErrorConfig {
  /**
   * The time the block lifts, as an ISO 8601 UTC time.
   */
  readonly blockedUntil: Timestamp;
}

/**
 * An extension of {@link ToolingError} that reports a write held back while GitHub's secondary
 * rate limit is in effect, so nothing was sent to GitHub.
 */
export class WriteCooldownError extends ToolingError<WriteCooldownErrorConfig> {
  public get blockedUntil(): Timestamp {
    return this.config.blockedUntil;
  }

  protected describe(): string {
    return (
      `GitHub's secondary rate limit is in effect until ${this.config.blockedUntil}, ` +
      'so nothing was sent.'
    );
  }
}

/**
 * Checks whether a failed comment write is known to have left nothing on GitHub, so that it may be
 * retried without posting the comment twice.
 */
export const isUnsentWrite = (error: PostedCommentError): boolean =>
  error instanceof CommandNotStartedError ||
  error instanceof GitHubRefusedError ||
  error instanceof WriteCooldownError;

/**
 * Defines what an {@link AbandonedReviewError} reports about the review it left on GitHub.
 */
export interface AbandonedReviewErrorConfig extends ToolingErrorConfig {
  /**
   * The failure that stopped the posting, rather than the failure of the delete that followed it.
   */
  readonly cause: PostedCommentError;
  readonly reviewId: number;
}

/**
 * An extension of {@link ToolingError} that reports a review whose posting stopped partway and
 * whose pending review could not be deleted, so the review is on GitHub, either pending with only
 * some of its comments or already submitted.
 */
export class AbandonedReviewError extends ToolingError<AbandonedReviewErrorConfig> {
  public get reviewId(): number {
    return this.config.reviewId;
  }

  protected describe(): string {
    return (
      `Posting the review stopped partway, and review ${this.config.reviewId} could not be ` +
      'deleted, so it is on GitHub either pending with part of its comments or already submitted.'
    );
  }
}

/**
 * Defines what a {@link WithdrawnReviewError} reports about the failure that stopped a review's
 * posting.
 */
export interface WithdrawnReviewErrorConfig extends ToolingErrorConfig {
  readonly cause: PostedCommentError;
}

/**
 * An extension of {@link ToolingError} that reports a review whose posting stopped partway and
 * whose pending review was then deleted, so nothing the review carried is on GitHub.
 */
export class WithdrawnReviewError extends ToolingError<WithdrawnReviewErrorConfig> {
  protected describe(): string {
    return (
      'Posting the review stopped partway and its pending review was deleted, so nothing was ' +
      `posted: ${this.config.cause.message}`
    );
  }
}
