import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { LedgerSaveError } from './types.mts';
import type { ReviewWriteGap } from '../../../../config/pull-requests/review-write-classes.mts';
import type { PostedCommentError, PostedReview } from '../../client/index.mts';
import type {
  EditedCommentTarget,
  Hash,
  IllegalTransition,
  ItemKey,
  LedgerAvailability,
} from '../ledger/index.mts';

export interface UnidentifiedWriteErrorConfig extends ToolingErrorConfig {
  readonly gaps: readonly ReviewWriteGap[];
}

/**
 * An extension of {@link ToolingError} that reports a write not posted, because its payload is not
 * identified in full.
 */
export class UnidentifiedWriteError extends ToolingError<UnidentifiedWriteErrorConfig> {
  protected describe(): string {
    return (
      'The write was not posted, because its payload is not identified in full ' +
      `(${this.config.gaps.join(', ')}).`
    );
  }
}

export interface PayloadWriteErrorConfig extends ToolingErrorConfig {
  readonly payloadHash: Hash;
}

/**
 * An extension of {@link ToolingError} that reports a write not posted, because the ledger already
 * records its payload as posted.
 */
export class DuplicateWriteError extends ToolingError<PayloadWriteErrorConfig> {
  protected describe(): string {
    return (
      'The write was not posted, because the ledger records it as posted ' +
      `(${this.config.payloadHash}).`
    );
  }
}

/**
 * An extension of {@link ToolingError} that reports a write GitHub may already carry.
 */
export class OutcomeUnknownError extends ToolingError<PayloadWriteErrorConfig> {
  protected describe(): string {
    return (
      'GitHub may already carry this write, so check the pull request on GitHub before posting ' +
      `it again (${this.config.payloadHash}).`
    );
  }
}

/**
 * Defines the refused write's payload, and either the availability of the ledger it was refused
 * under or the path a quarantined ledger's corrupt file was moved to.
 */
export type UnverifiableWriteErrorConfig = PayloadWriteErrorConfig &
  (
    | { readonly availability: LedgerAvailability; readonly quarantinedPath?: never }
    | { readonly availability?: never; readonly quarantinedPath: string }
  );

/**
 * An extension of {@link ToolingError} that reports a write not posted, because the ledger cannot
 * show whether it was posted before and the caller has not confirmed it is absent from GitHub.
 *
 * A reply or a conversation comment is refused so where the ledger is newer or unreadable. A reply,
 * a conversation comment or a review is refused so where the ledger names a quarantine and records
 * nothing of the write, because the record of earlier posts went aside with the corrupt file.
 *
 * By product decision, a ledger that cannot be checked refuses these writes, because a retried
 * write would post twice and a timed-out post's unknown outcome would never be recorded where the
 * ledger is newer or unreadable.
 */
export class UnverifiableWriteError extends ToolingError<UnverifiableWriteErrorConfig> {
  protected describe(): string {
    if (this.config.availability === undefined) {
      return (
        'The write was not posted, because an earlier review ledger was corrupt and was moved ' +
        `aside to ${this.config.quarantinedPath}, so the ledger cannot show whether this write ` +
        `was posted before (${this.config.payloadHash}). Check the pull request on GitHub, and ` +
        'confirm the write is absent to post it. Once you have checked what the pull request ' +
        'already carries, the clear-ledger-quarantine command clears the marker.'
      );
    }
    return (
      `The write was not posted, because the review ledger is ${this.config.availability}, so ` +
      'it can neither check for an earlier post of this write nor record this one ' +
      `(${this.config.payloadHash}). Check the pull request on GitHub, and confirm the write is ` +
      'absent to post it unrecorded.'
    );
  }
}

export interface WriteFailedErrorConfig extends PayloadWriteErrorConfig {
  readonly cause: PostedCommentError;
}

/**
 * An extension of {@link ToolingError} that reports a write that never reached GitHub, because
 * `gh` did not start or GitHub refused it.
 *
 * The write may be posted again. Only a command that never started or a 4xx refusal is known not to
 * have reached GitHub, so every other failure may have posted and is not this error.
 */
export class WriteFailedError extends ToolingError<WriteFailedErrorConfig> {
  protected describe(): string {
    return (
      'The command never started or GitHub refused the write, ' +
      `so it may be posted again: ${this.config.cause.message}`
    );
  }
}

/**
 * Defines the failed or unknown outcome of a write, and the refused ledger move or failed save that
 * left it unrecorded.
 */
export interface UnrecordedOutcomeErrorConfig extends PayloadWriteErrorConfig {
  readonly cause: IllegalTransition | LedgerSaveError;
  readonly outcome: OutcomeUnknownError | WriteFailedError;
}

/**
 * An extension of {@link ToolingError} that reports a write whose failed or unknown outcome the
 * ledger could not record.
 */
export class UnrecordedOutcomeError extends ToolingError<UnrecordedOutcomeErrorConfig> {
  protected describe(): string {
    return (
      `The write's outcome could not be recorded in the ledger: ${this.config.cause.message} ` +
      `The outcome was: ${this.config.outcome.message}`
    );
  }
}

/**
 * Defines the target an edit was refused for, and the body that target holds now.
 */
export interface TargetEditedSincePostedConfig extends ToolingErrorConfig {
  readonly currentBody: string;
  readonly target: EditedCommentTarget;
}

/**
 * An extension of {@link ToolingError} that reports an edit not posted, because its target's body
 * changed since the posting route posted it.
 */
export class TargetEditedSincePosted extends ToolingError<TargetEditedSincePostedConfig> {
  public get currentBody(): string {
    return this.config.currentBody;
  }

  public get target(): EditedCommentTarget {
    return this.config.target;
  }

  protected describe(): string {
    return (
      `The edit was not posted, because ${this.config.target.kind} ${this.config.target.id} ` +
      'changed on GitHub since this tooling posted it. Reply to it or ask its author instead.'
    );
  }
}

/**
 * Defines the review GitHub created or submitted, and the refused ledger move or failed save that
 * left it unrecorded.
 */
export interface UnrecordedReviewErrorConfig extends PayloadWriteErrorConfig {
  readonly cause: IllegalTransition | LedgerSaveError;
  readonly review: PostedReview;
}

/**
 * An extension of {@link ToolingError} that reports a review GitHub created or submitted and the
 * ledger could not record.
 */
export class UnrecordedReviewError extends ToolingError<UnrecordedReviewErrorConfig> {
  public get review(): PostedReview {
    return this.config.review;
  }

  protected describe(): string {
    return (
      `GitHub created or submitted review ${this.config.review.id} ` +
      `(${this.config.review.state}), and the ledger could not record ` +
      `it: ${this.config.cause.message}`
    );
  }
}

/**
 * Defines the pending review GitHub deleted, its items, and the ledger failure that left those
 * items out of drafts.
 */
export interface UnrecordedReviewDeletionErrorConfig extends ToolingErrorConfig {
  readonly cause: LedgerSaveError;
  readonly items: readonly ItemKey[];
  readonly reviewId: number;
}

/**
 * An extension of {@link ToolingError} that reports a pending review GitHub deleted whose items the
 * ledger could not return to drafts.
 */
export class UnrecordedReviewDeletionError extends ToolingError<UnrecordedReviewDeletionErrorConfig> {
  protected describe(): string {
    return (
      `GitHub deleted pending review ${this.config.reviewId}, and the ledger could not return ` +
      `its items (${this.config.items.join(', ')}) to drafts: ${this.config.cause.message}`
    );
  }
}

/**
 * Defines the comment GitHub deleted, and the ledger failure that left the items claiming it open.
 */
export interface UnrecordedCommentDeletionErrorConfig extends ToolingErrorConfig {
  readonly cause: LedgerSaveError;
  readonly target: EditedCommentTarget;
}

/**
 * An extension of {@link ToolingError} that reports a comment GitHub deleted whose claiming items
 * the ledger could not close.
 */
export class UnrecordedCommentDeletionError extends ToolingError<UnrecordedCommentDeletionErrorConfig> {
  protected describe(): string {
    return (
      `GitHub deleted ${this.config.target.kind} ${this.config.target.id}, and the ledger could ` +
      `not close the items that claimed it: ${this.config.cause.message}`
    );
  }
}

/**
 * Defines the pull request whose review was not submitted for want of a stored body.
 */
export interface MissingReviewBodyErrorConfig extends ToolingErrorConfig {
  readonly pullRequest: number;
}

/**
 * An extension of {@link ToolingError} that reports a review not submitted, because its stored body
 * is empty.
 *
 * By product decision, a submitted review always carries the body stored for it.
 */
export class MissingReviewBodyError extends ToolingError<MissingReviewBodyErrorConfig> {
  protected describe(): string {
    return (
      `The review on pull request ${this.config.pullRequest} was not submitted, because its ` +
      'stored body is empty.'
    );
  }
}

/**
 * Defines the review a body edit was refused for, and the body that review holds now.
 */
export interface ReviewBodyEditedSincePostedConfig extends ToolingErrorConfig {
  readonly currentBody: string;
  readonly reviewId: number;
}

/**
 * An extension of {@link ToolingError} that reports a review body edit not posted, because the
 * review's body changed on GitHub since this tooling posted it.
 */
export class ReviewBodyEditedSincePosted extends ToolingError<ReviewBodyEditedSincePostedConfig> {
  public get currentBody(): string {
    return this.config.currentBody;
  }

  protected describe(): string {
    return (
      `The edit was not posted, because the body of review ${this.config.reviewId} changed on ` +
      'GitHub since this tooling posted it.'
    );
  }
}

/**
 * Defines the pull request and the review a body edit was refused for.
 */
export interface ReviewNotViewersErrorConfig extends ToolingErrorConfig {
  readonly pullRequest: number;
  readonly reviewId: number;
}

/**
 * An extension of {@link ToolingError} that reports a review body edit not posted, because the
 * review is not among the signed-in account's reviews on the pull request, as where no review has
 * the id.
 */
export class ReviewNotViewersError extends ToolingError<ReviewNotViewersErrorConfig> {
  protected describe(): string {
    return (
      `The edit was not posted, because review ${this.config.reviewId} on pull request ` +
      `${this.config.pullRequest} is not one of the signed-in account's reviews.`
    );
  }
}
