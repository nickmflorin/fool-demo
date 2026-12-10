import type { Result } from '@tooling/lib/errors';
import { shellQuote } from '@tooling/lib/shell';

import type {
  CheckedReviewBodyEdit,
  EditedReviewBody,
  PostingRouteAtOptions,
  ReviewAddress,
  ReviewBodyEdit,
  ReviewBodyEditError,
} from './types.mts';
import type { GraphqlReadError } from '../../client/index.mts';
import type { ItemKey, ReviewBodyLookup, ReviewLedger } from '../ledger/index.mts';

import {
  ReviewWriteClass,
  ReviewWriteEndpoint,
} from '../../../../config/pull-requests/review-write-classes.mts';
import { Lazy } from '../../../base/index.mts';
import { ReviewWriteRoute } from '../../client/index.mts';
import { PostedReviewBody } from '../feedback/index.mts';
import { ReviewBodyRecord, WriteState } from '../ledger/index.mts';

import { EditPrecondition } from './constants.mts';
import {
  ReviewBodyEditedSincePosted,
  ReviewNotViewersError,
  UnrecordedReviewError,
} from './errors.mts';
import { unpostedOutcomeOf } from './outcomes.mts';
import { WriteRecorder } from './write-recorder.mts';

/**
 * Owns the recorded rewrite of one of the signed-in account's review bodies on GitHub, with the
 * ledger's record of the write and the closing of the body-only items the new body no longer lists.
 */
export class RecordedReviewBody {
  readonly #address: ReviewAddress;
  readonly #options: PostingRouteAtOptions;
  readonly #recorder = new Lazy(() => WriteRecorder.at(this.#options));

  private constructor(address: ReviewAddress, options: PostingRouteAtOptions) {
    this.#address = address;
    this.#options = options;
  }

  static #preconditionOf(
    ledger: ReviewLedger,
    { body, reviewId }: ReviewBodyLookup,
  ): Result<EditPrecondition, ReviewBodyEditedSincePosted> {
    switch (ledger.reviewBodyRecordOf({ body, reviewId })) {
      case ReviewBodyRecord.Differs:
        return { error: new ReviewBodyEditedSincePosted({ currentBody: body, reviewId }) };
      case ReviewBodyRecord.Matches:
        return { data: EditPrecondition.Verified };
      case ReviewBodyRecord.Unrecorded:
        return { data: EditPrecondition.Unchecked };
    }
  }

  #bodyEdited(
    ledger: ReviewLedger,
    edit: ReviewBodyEdit,
  ): Result<EditedReviewBody, ReviewBodyEditError> {
    const posted = PostedReviewBody.of(edit.live);
    const isUnchanged = posted.isSameTextAs(edit.body);
    if (isUnchanged && edit.removedItems.some(key => posted.mentions(key))) {
      return {
        error: new ReviewBodyEditedSincePosted({
          currentBody: edit.live,
          reviewId: edit.reviewId,
        }),
      };
    }
    const removed = ledger.bodyItemsRemoved({
      githubReviewId: edit.reviewId,
      items: edit.removedItems,
    });
    /* istanbul ignore next -- the removed items are the review's own body-only items, read from the
       same ledger a moment before, so the removal cannot refuse them. Permanent. */
    if (removed.error) {
      return { error: removed.error };
    }
    if (isUnchanged) {
      const saved = removed.data.save();
      if (saved.error) {
        return { error: saved.error };
      }
      return {
        data: {
          isChanged: false,
          payloadHash: edit.write.payloadHash,
          removedItems: edit.removedItems,
          reviewId: edit.reviewId,
        },
      };
    }
    const precondition = RecordedReviewBody.#preconditionOf(ledger, {
      body: edit.live,
      reviewId: edit.reviewId,
    });
    if (precondition.error) {
      return { error: precondition.error };
    }
    return this.#bodySent(ledger, { edit, precondition: precondition.data });
  }

  #bodySent(
    ledger: ReviewLedger,
    { edit, precondition }: CheckedReviewBodyEdit,
  ): Result<EditedReviewBody, ReviewBodyEditError> {
    const posting = edit.write.saved(
      { data: ledger },
      { githubCommentId: null, state: WriteState.Posting },
    );
    if (posting.error) {
      return { error: posting.error };
    }
    const { data, error } = edit.send();
    if (error) {
      return edit.write.outcomeSaved(
        { data: posting.data },
        unpostedOutcomeOf(error, edit.write.payloadHash),
      );
    }
    const saved = edit.write.saved(
      posting.data.bodyItemsRemoved({ githubReviewId: edit.reviewId, items: edit.removedItems }),
      { githubCommentId: data.id, state: WriteState.Posted },
    );
    if (saved.error) {
      return {
        error: new UnrecordedReviewError({
          cause: saved.error,
          payloadHash: edit.write.payloadHash,
          review: data,
        }),
      };
    }
    return {
      data: {
        isChanged: true,
        payloadHash: edit.write.payloadHash,
        precondition,
        removedItems: edit.removedItems,
        review: data,
        reviewId: edit.reviewId,
      },
    };
  }

  #liveBody(): Result<string, GraphqlReadError | ReviewNotViewersError> {
    const { data, error } = this.#options.client.getReviewState(this.#address);
    if (error) {
      return { error };
    }
    const live = data.reviews.find(({ id }) => id === this.#address.reviewId);
    if (live === undefined) {
      return {
        error: new ReviewNotViewersError({
          pullRequest: this.#address.pullRequest,
          reviewId: this.#address.reviewId,
        }),
      };
    }
    return { data: live.body };
  }

  #recorded(
    body: string,
    removedItemsOf: (
      ledger: ReviewLedger,
      live: string,
    ) => Result<readonly ItemKey[], ReviewBodyEditedSincePosted>,
  ): Result<EditedReviewBody, ReviewBodyEditError> {
    const { request } = ReviewWriteRoute.of({
      endpoint: ReviewWriteEndpoint.ReviewEdit,
      owner: this.#address.owner,
      parts: { id: this.#address.reviewId, number: this.#address.pullRequest },
      repo: this.#address.repo,
    });
    return this.#recorder.value.recording(
      {
        body,
        command:
          `gh api --method ${request.method} ${shellQuote(request.path)} ` +
          `-f ${shellQuote(`body=${body}`)}`,
        event: null,
        pullRequest: this.#address.pullRequest,
        writeClass: ReviewWriteClass.Edit,
      },
      (ledger, write) => {
        const live = this.#liveBody();
        if (live.error) {
          return { error: live.error };
        }
        const removedItems = removedItemsOf(ledger, live.data);
        if (removedItems.error) {
          return { error: removedItems.error };
        }
        return this.#bodyEdited(ledger, {
          body,
          live: live.data,
          removedItems: removedItems.data,
          reviewId: this.#address.reviewId,
          send: () => this.#options.client.editReview({ ...this.#address, body }),
          write,
        });
      },
    );
  }

  public static of(address: ReviewAddress, options: PostingRouteAtOptions): RecordedReviewBody {
    return new RecordedReviewBody(address, options);
  }

  /**
   * Replaces the body on GitHub with the given text and closes the body-only items the new body no
   * longer lists.
   */
  public replace(body: string): Result<EditedReviewBody, ReviewBodyEditError> {
    const listed = new Set(PostedReviewBody.of(body).itemIds);
    return this.#recorded(body, ledger => ({
      data: [...ledger.bodyItemKeysOf(this.#address.reviewId)].filter(key => !listed.has(key)),
    }));
  }

  /**
   * Rewrites the posted body without the given items' rows and ids, refusing with
   * {@link ReviewBodyEditedSincePosted} where the body changed on GitHub since it was read.
   *
   * Of the given items, only those the ledger holds as body-only items of the review are closed.
   */
  public without(itemIds: readonly string[]): Result<EditedReviewBody, ReviewBodyEditError> {
    const live = this.#liveBody();
    if (live.error) {
      return { error: live.error };
    }
    const dropped = new Set(itemIds);
    const posted = PostedReviewBody.of(live.data);
    const rewritten = posted.without(itemIds);
    if (posted.isSameTextAs(rewritten) && itemIds.some(itemId => posted.mentions(itemId))) {
      return {
        error: new ReviewBodyEditedSincePosted({
          currentBody: live.data,
          reviewId: this.#address.reviewId,
        }),
      };
    }
    return this.#recorded(rewritten, (ledger, current) =>
      current === live.data
        ? {
            data: [...ledger.bodyItemKeysOf(this.#address.reviewId)].filter(key =>
              dropped.has(key),
            ),
          }
        : {
            error: new ReviewBodyEditedSincePosted({
              currentBody: current,
              reviewId: this.#address.reviewId,
            }),
          },
    );
  }
}
