import type { Result } from '@tooling/lib/errors';

import type {
  OwnPendingReview,
  PostingPlan,
  ReviewPublicationData,
  SubmissionError,
  SubmitPostingPlan,
} from './types.mts';
import type {
  DeletedPendingReview,
  PendingReviewDeletionError,
  PostedReviewWrite,
  ReviewRequestFields,
} from '../posting/index.mts';

import { PostMode } from '../ledger/index.mts';

/**
 * Publishes a submission's review to GitHub through the posting route, as a pending review or a
 * submitted one.
 *
 * GitHub's REST API has no call that adds comments to an existing pending review, so a pending
 * review that gains comments is deleted and created again.
 */
export class ReviewPublication {
  readonly #data: ReviewPublicationData;

  private constructor(data: ReviewPublicationData) {
    this.#data = data;
  }

  #fieldsOf(body: string): ReviewRequestFields {
    return {
      body,
      confirmedAbsent: this.#data.request.confirmedAbsent,
      owner: this.#data.request.owner,
      pullRequest: this.#data.request.pullRequest,
      repo: this.#data.request.repo,
    };
  }

  #replacedPending({
    existingReview,
    strandedItems,
  }: PostingPlan): Result<DeletedPendingReview | null, PendingReviewDeletionError> {
    if (existingReview === null) {
      return { data: null };
    }
    return this.deletePending({
      ...existingReview,
      items: [...existingReview.items, ...strandedItems],
    });
  }

  #submitted(posting: SubmitPostingPlan): Result<PostedReviewWrite, SubmissionError> {
    if (posting.existingReview !== null && posting.isOnExistingReview) {
      return this.#data.route.submitReview({
        ...this.#fieldsOf(posting.body),
        event: posting.event,
        items: [...posting.existingReview.items, ...posting.parkedItems],
        reviewId: posting.existingReview.reviewId,
      });
    }
    const deleted = this.#replacedPending(posting);
    if (deleted.error) {
      return { error: deleted.error };
    }
    return this.#data.route.submitReview({
      ...this.#fieldsOf(posting.body),
      commitId: this.#data.headSha,
      event: posting.event,
      items: posting.items,
      parkedItems: posting.parkedItems,
    });
  }

  public static of(data: ReviewPublicationData): ReviewPublication {
    return new ReviewPublication(data);
  }

  public deletePending(
    review: null | OwnPendingReview,
  ): Result<DeletedPendingReview | null, PendingReviewDeletionError> {
    if (review === null) {
      return { data: null };
    }
    return this.#data.route
      .review({
        owner: this.#data.request.owner,
        pullRequest: this.#data.request.pullRequest,
        repo: this.#data.request.repo,
        reviewId: review.reviewId,
      })
      .deletePending(review.items);
  }

  public post(posting: PostingPlan): Result<PostedReviewWrite, SubmissionError> {
    switch (posting.mode) {
      case PostMode.Pending: {
        const deleted = this.#replacedPending(posting);
        if (deleted.error) {
          return { error: deleted.error };
        }
        return this.#data.route.createPendingReview({
          ...this.#fieldsOf(posting.body),
          commitId: this.#data.headSha,
          items: posting.items,
          parkedItems: posting.parkedItems,
        });
      }
      case PostMode.Submit:
        return this.#submitted(posting);
    }
  }
}
