import type { Result } from '@tooling/lib/errors';
import { ReviewCommentPaceMs } from '@tooling/monorepo/config/github';
import type {
  CreateReviewOptions,
  PostedCommentError,
  PostedReview,
  SubmitReviewOptions,
} from '@tooling/monorepo/model/github/client';
import {
  AbandonedReviewError,
  isUnsentWrite,
  ReviewStateName,
  WithdrawnReviewError,
} from '@tooling/monorepo/model/github/client';

import type {
  IWriteCooldown,
  PacedReviewSteps,
  PacedReviewWriterOptions,
  ReviewLookupOptions,
} from './types.mts';

/**
 * Posts a review as a pending review built one comment thread at a time, submits it where it has an
 * event, and deletes the pending review where a step fails.
 *
 * The GitHub limits that make a large review post this way are stated on
 * {@link PacedReviewCommentThreshold}.
 */
export class PacedReviewWriter {
  readonly #cooldown: IWriteCooldown | null;
  readonly #pause: (milliseconds: number) => void;
  readonly #steps: PacedReviewSteps;

  private constructor({ cooldown, pause, steps }: PacedReviewWriterOptions) {
    this.#cooldown = cooldown;
    this.#pause = pause;
    this.#steps = steps;
  }

  public static of(options: PacedReviewWriterOptions): PacedReviewWriter {
    return new PacedReviewWriter(options);
  }

  /**
   * Deletes the pending review a failed step left behind, and returns the error that says how much
   * of the review reached GitHub.
   *
   * A pending review left on GitHub stays under the signed-in account, where it later reads as that
   * account's own pending notes. GitHub refuses to delete a review that was in fact submitted,
   * so a failed delete leaves a review that may be pending or submitted.
   *
   * @param {ReviewLookupOptions} lookup The pending review to delete.
   * @param {PostedCommentError} cause The failure that stopped the review's post.
   *
   * @returns {Result<PostedReview, PostedCommentError>} The error the post ends with, never a
   *   review.
   */
  public abandon(
    lookup: ReviewLookupOptions,
    cause: PostedCommentError,
  ): Result<PostedReview, PostedCommentError> {
    const deleted = this.#steps.deletePending(lookup);
    if (deleted.error !== undefined) {
      return { error: new AbandonedReviewError({ cause, reviewId: lookup.reviewId }) };
    }
    if (isUnsentWrite(cause)) {
      return { error: cause };
    }
    return { error: new WithdrawnReviewError({ cause }) };
  }

  public create(options: CreateReviewOptions): Result<PostedReview, PostedCommentError> {
    const pending = this.#steps.createAtOnce({
      ...options,
      comments: options.comments.slice(0, 1),
      event: null,
    });
    if (pending.error !== undefined) {
      return pending;
    }
    const lookup: ReviewLookupOptions = {
      owner: options.owner,
      pullRequest: options.pullRequest,
      repo: options.repo,
      reviewId: pending.data.id,
    };
    const posted = this.#complete(options, pending.data, lookup);
    if (posted.error !== undefined) {
      return this.abandon(lookup, posted.error);
    }
    this.#cooldown?.recordCompletion();
    return posted;
  }

  #complete(
    { body, comments, event }: CreateReviewOptions,
    pending: PostedReview,
    lookup: ReviewLookupOptions,
  ): Result<PostedReview, PostedCommentError> {
    for (const comment of comments.slice(1)) {
      this.#pause(ReviewCommentPaceMs * (this.#cooldown?.state().paceMultiplier ?? 1));
      const thread = this.#steps.addThread({ comment, reviewNodeId: pending.nodeId });
      if (thread.error !== undefined) {
        return thread;
      }
    }
    if (event === null) {
      return { data: pending };
    }
    return this.#submit({ ...lookup, body, event });
  }

  /**
   * Submits the pending review, and reads it back where the submit failed in a way that may have
   * reached GitHub, to learn whether the review was submitted after all.
   *
   * GitHub has answered a review's submit with HTTP 502 although it had submitted the review.
   */
  #submit(options: SubmitReviewOptions): Result<PostedReview, PostedCommentError> {
    const submitted = this.#steps.submit(options);
    if (submitted.error === undefined || isUnsentWrite(submitted.error)) {
      return submitted;
    }
    const review = this.#steps.readReview(options);
    if (review.error !== undefined || review.data.state === ReviewStateName.Pending) {
      return submitted;
    }
    return review;
  }
}
