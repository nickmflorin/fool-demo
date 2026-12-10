import type { Result } from '@tooling/lib/errors';

import type {
  DeletedPendingReview,
  PendingReviewDeletionError,
  PostingRouteAtOptions,
  ReviewAddress,
} from './types.mts';
import type { ItemKey } from '../ledger/index.mts';

import { ReviewWriteGap } from '../../../../config/pull-requests/review-write-classes.mts';
import { Lazy } from '../../../base/index.mts';
import { GitHubRepositorySegment } from '../../tool-calls/index.mts';
import { ledgerKeyOf, ReviewLedger } from '../ledger/index.mts';

import { UnidentifiedWriteError, UnrecordedReviewDeletionError } from './errors.mts';
import { RecordedReviewBody } from './review-body.mts';

/**
 * Owns the recorded writes to one of the signed-in account's reviews on GitHub: the rewrite of its
 * body, through {@link RecordedReviewBody}, and the deletion of it while it is pending, which
 * returns its items to drafts.
 */
export class RecordedReview {
  readonly #address: ReviewAddress;
  readonly #options: PostingRouteAtOptions;
  readonly #body = new Lazy(() => RecordedReviewBody.of(this.#address, this.#options));

  private constructor(address: ReviewAddress, options: PostingRouteAtOptions) {
    this.#address = address;
    this.#options = options;
  }

  public get body(): RecordedReviewBody {
    return this.#body.value;
  }

  #pendingDeleted(
    ledger: ReviewLedger,
    items: readonly ItemKey[],
  ): Result<DeletedPendingReview, PendingReviewDeletionError> {
    const rebuilt = ledger.pendingRebuilt({
      githubReviewId: this.#address.reviewId,
      items,
    });
    if (rebuilt.error) {
      return { error: rebuilt.error };
    }
    const deleted = this.#options.client.deletePendingReview(this.#address);
    if (deleted.error) {
      return { error: deleted.error };
    }
    const saved = rebuilt.data.save();
    if (saved.error) {
      return {
        error: new UnrecordedReviewDeletionError({
          cause: saved.error,
          items,
          reviewId: this.#address.reviewId,
        }),
      };
    }
    return { data: { returnedItems: items, reviewId: this.#address.reviewId } };
  }

  public static of(address: ReviewAddress, options: PostingRouteAtOptions): RecordedReview {
    return new RecordedReview(address, options);
  }

  public deletePending(
    items: readonly ItemKey[],
  ): Result<DeletedPendingReview, PendingReviewDeletionError> {
    if (
      !GitHubRepositorySegment.test(this.#address.owner) ||
      !GitHubRepositorySegment.test(this.#address.repo)
    ) {
      return { error: new UnidentifiedWriteError({ gaps: [ReviewWriteGap.Repository] }) };
    }
    return ReviewLedger.lockedWritable(ledgerKeyOf(this.#address), this.#options.ledger, ledger =>
      this.#pendingDeleted(ledger, items),
    );
  }
}
