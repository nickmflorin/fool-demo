import type { Result } from '@tooling/lib/errors';
import { shellQuote } from '@tooling/lib/shell';

import type {
  CreatedReview,
  FailedReview,
  LocatedItems,
  PendingReviewRequest,
  PlannedReview,
  PostedReviewWrite,
  PostingRouteAtOptions,
  PublishedReview,
  ReviewAddress,
  ReviewAttempt,
  ReviewPostingError,
  ReviewPostingItem,
  SubmitReviewRequest,
  UnpostedReview,
} from './types.mts';
import type { NewReviewComment } from '../../client/index.mts';
import type { IllegalTransition, ItemKey, ReviewLedger } from '../ledger/index.mts';

import {
  RecordedWriteRefusal,
  RecordedWriteRefusals,
} from '../../../../config/pull-requests/ledger.mts';
import {
  ReviewWriteClass,
  WriteMethod,
} from '../../../../config/pull-requests/review-write-classes.mts';
import { Lazy } from '../../../base/index.mts';
import { PublicationRoute, WriteState } from '../ledger/index.mts';

import {
  MissingReviewBodyError,
  UnrecordedReviewError,
  UnverifiableWriteError,
} from './errors.mts';
import { refusalErrorOf, unpostedOutcomeOf } from './outcomes.mts';
import { RecordedReview } from './review.mts';
import { WriteRecorder } from './write-recorder.mts';

/**
 * Posts reviews to GitHub over the REST API, records each write and each item move in the pull
 * request's review ledger, and hands out the {@link RecordedReview} a review address names, which
 * rewrites its body and deletes it while pending.
 *
 * The caller's confirmation that a review recorded as posted is absent from GitHub lifts its
 * refusal only for a pending review, because GitHub lets its author delete a pending review outside
 * this tool, and never a submitted one.
 *
 * The route refuses a write where the ledger is read-only, under the ledger lock and before any
 * GitHub call, through {@link ReviewLedger.lockedWritable}.
 *
 * By product decision, the route refuses a review that a ledger naming a quarantine records nothing
 * of unless the caller confirms it is absent from GitHub, and posts and records it where the caller
 * does. The record of earlier posts went aside with the corrupt file, so a retried review would
 * post twice.
 */
export class ReviewPostingRoute {
  readonly #options: PostingRouteAtOptions;
  readonly #recorder = new Lazy(() => WriteRecorder.at(this.#options));

  private constructor(options: PostingRouteAtOptions) {
    this.#options = options;
  }

  static #bodyOnlyKeysOf(items: readonly ReviewPostingItem[]): ItemKey[] {
    return items.flatMap(({ comment, key }) => (comment === null ? [key] : []));
  }

  static #commentsOf(items: readonly ReviewPostingItem[]): NewReviewComment[] {
    return items.flatMap(({ comment }) => (comment === null ? [] : [comment]));
  }

  static #locatedItemsOf(ledger: ReviewLedger, { attempt, review }: CreatedReview): LocatedItems {
    if (attempt.postedItems.length === 0) {
      return { items: [], readError: null };
    }
    const { data, error } = attempt.readState();
    if (error) {
      return {
        items: attempt.postedItems.map(item => ({ item, location: null })),
        readError: error,
      };
    }
    return {
      items: ledger.postedItemsOf({
        comments: data.reviews.find(({ id }) => id === review.id)?.comments ?? [],
        items: attempt.postedItems,
        sent: new Map(
          attempt.sentItems.flatMap(({ comment, key }) =>
            comment === null ? [] : [[key, comment] as const],
          ),
        ),
      }),
      readError: null,
    };
  }

  /**
   * Moves the attempt's items to posting under its payload hash, first unwinding the items already
   * posting under that hash from an earlier attempt whose outcome is unknown. The result is an
   * {@link IllegalTransition} where the ledger refuses the move.
   */
  static #postingMoved(
    ledger: ReviewLedger,
    { bodyOnlyItems, movedItems, write }: ReviewAttempt,
  ): Result<ReviewLedger, IllegalTransition> {
    const moved = new Set(movedItems);
    const retried = ledger.pendingItems.flatMap(item =>
      moved.has(item.key) && item.payloadHash === write.payloadHash ? [item.key] : [],
    );
    const unwound =
      retried.length === 0 ? { data: ledger } : ledger.postingFailed(retried, write.payloadHash);
    /* istanbul ignore if -- every retried key is pending and posting under this hash, which is all
       the ledger checks before it unwinds an item */
    if (unwound.error) {
      return { error: unwound.error };
    }
    return unwound.data.posting(movedItems, write.payloadHash, bodyOnlyItems);
  }

  #attempted(
    ledger: ReviewLedger,
    attempt: ReviewAttempt,
  ): Result<PostedReviewWrite, ReviewPostingError> {
    const { data, error } = attempt.send();
    if (error) {
      return this.#unposted(ledger, { attempt, cause: error });
    }
    if (attempt.event === null) {
      return this.#created(ledger, { attempt, review: data });
    }
    return this.#published(ledger, { attempt, event: attempt.event, review: data });
  }

  #created(
    ledger: ReviewLedger,
    { attempt, review }: CreatedReview,
  ): Result<PostedReviewWrite, ReviewPostingError> {
    const saved = attempt.write.saved(
      { data: ledger },
      { githubCommentId: review.id, state: WriteState.Posted },
    );
    if (saved.error) {
      return {
        error: new UnrecordedReviewError({
          cause: saved.error,
          payloadHash: attempt.write.payloadHash,
          review,
        }),
      };
    }
    return {
      data: {
        event: null,
        payloadHash: attempt.write.payloadHash,
        postedItems: attempt.postedItems,
        review,
      },
    };
  }

  #post({
    body,
    owner,
    pullRequest,
    repo,
    resource,
    ...attempt
  }: PlannedReview): Result<PostedReviewWrite, ReviewPostingError> {
    return this.#recorder.value.recording(
      {
        body,
        command: [
          `gh api --method ${WriteMethod.Post} ${shellQuote(`repos/${owner}/${repo}/${resource}`)}`,
          `-f ${shellQuote(`body=${body}`)}`,
          ...(attempt.event === null ? [] : [`-f ${shellQuote(`event=${attempt.event}`)}`]),
        ].join(' '),
        event: attempt.event,
        pullRequest,
        writeClass: ReviewWriteClass.Review,
      },
      (ledger, write) =>
        this.#recorded(ledger, {
          ...attempt,
          readState: () => this.#options.client.getReviewState({ owner, pullRequest, repo }),
          write,
        }),
    );
  }

  #published(
    ledger: ReviewLedger,
    { attempt, event, review }: PublishedReview,
  ): Result<PostedReviewWrite, ReviewPostingError> {
    const { items, readError } = ReviewPostingRoute.#locatedItemsOf(ledger, { attempt, review });
    const saved = attempt.write.saved(
      ledger.posted({
        event,
        githubReviewId: review.id,
        items,
        route: PublicationRoute.Review,
      }),
      { githubCommentId: review.id, state: WriteState.Posted },
    );
    if (saved.error) {
      return {
        error: new UnrecordedReviewError({
          cause: saved.error,
          payloadHash: attempt.write.payloadHash,
          review,
        }),
      };
    }
    return {
      data: {
        event,
        locationReadError: readError,
        payloadHash: attempt.write.payloadHash,
        postedItems: attempt.postedItems,
        review,
      },
    };
  }

  #recorded(
    ledger: ReviewLedger,
    attempt: ReviewAttempt,
  ): Result<PostedReviewWrite, ReviewPostingError> {
    const recordedState = ledger.writeStateOf(attempt.write.payloadHash);
    if (recordedState === null) {
      return this.#sentFirst(ledger, attempt);
    }
    const refusal = RecordedWriteRefusals[recordedState];
    switch (refusal) {
      case null:
        return this.#sent(ledger, attempt);
      case RecordedWriteRefusal.Duplicate:
        return this.#repeatedDuplicate(ledger, attempt);
      case RecordedWriteRefusal.Unknown:
        return this.#repeatedUnknown(ledger, attempt);
    }
  }

  #repeatedDuplicate(
    ledger: ReviewLedger,
    attempt: ReviewAttempt,
  ): Result<PostedReviewWrite, ReviewPostingError> {
    if (!attempt.confirmedAbsent || attempt.event !== null) {
      return { error: refusalErrorOf(RecordedWriteRefusal.Duplicate, attempt.write.payloadHash) };
    }
    return this.#sent(ledger, attempt);
  }

  #repeatedUnknown(
    ledger: ReviewLedger,
    attempt: ReviewAttempt,
  ): Result<PostedReviewWrite, ReviewPostingError> {
    if (!attempt.confirmedAbsent) {
      return { error: refusalErrorOf(RecordedWriteRefusal.Unknown, attempt.write.payloadHash) };
    }
    return this.#sent(ledger, attempt);
  }

  #sent(
    ledger: ReviewLedger,
    attempt: ReviewAttempt,
  ): Result<PostedReviewWrite, ReviewPostingError> {
    const posting = attempt.write.saved(ReviewPostingRoute.#postingMoved(ledger, attempt), {
      githubCommentId: null,
      state: WriteState.Posting,
    });
    if (posting.error) {
      return { error: posting.error };
    }
    return this.#attempted(posting.data, attempt);
  }

  #sentFirst(
    ledger: ReviewLedger,
    attempt: ReviewAttempt,
  ): Result<PostedReviewWrite, ReviewPostingError> {
    if (ledger.quarantinedPath !== null && !attempt.confirmedAbsent) {
      return {
        error: new UnverifiableWriteError({
          payloadHash: attempt.write.payloadHash,
          quarantinedPath: ledger.quarantinedPath,
        }),
      };
    }
    return this.#sent(ledger, attempt);
  }

  #unposted(
    ledger: ReviewLedger,
    { attempt, cause }: FailedReview,
  ): Result<PostedReviewWrite, ReviewPostingError> {
    const unposted = unpostedOutcomeOf(cause, attempt.write.payloadHash);
    return attempt.write.outcomeSaved(this.#unpostedMove(ledger, { attempt, unposted }), unposted);
  }

  #unpostedMove(
    ledger: ReviewLedger,
    { attempt, unposted }: UnpostedReview,
  ): Result<ReviewLedger, IllegalTransition> {
    switch (unposted.state) {
      case WriteState.Failed:
        return ledger.postingFailed(attempt.movedItems, attempt.write.payloadHash);
      case WriteState.Unknown:
        return { data: ledger };
    }
  }

  public static at(options: PostingRouteAtOptions): ReviewPostingRoute {
    return new ReviewPostingRoute(options);
  }

  public createPendingReview({
    commitId,
    items,
    parkedItems,
    ...request
  }: PendingReviewRequest): Result<PostedReviewWrite, ReviewPostingError> {
    const keys = items.map(({ key }) => key);
    return this.#post({
      ...request,
      bodyOnlyItems: ReviewPostingRoute.#bodyOnlyKeysOf(items),
      event: null,
      movedItems: keys,
      postedItems: [...keys, ...parkedItems],
      resource: `pulls/${request.pullRequest}/reviews`,
      send: () =>
        this.#options.client.createReview({
          ...request,
          comments: ReviewPostingRoute.#commentsOf(items),
          commitId,
          event: null,
        }),
      sentItems: items,
    });
  }

  public review(address: ReviewAddress): RecordedReview {
    return RecordedReview.of(address, this.#options);
  }

  public submitReview(request: SubmitReviewRequest): Result<PostedReviewWrite, ReviewPostingError> {
    if (request.body.trim() === '') {
      return { error: new MissingReviewBodyError({ pullRequest: request.pullRequest }) };
    }
    if (request.reviewId === undefined) {
      const keys = request.items.map(({ key }) => key);
      return this.#post({
        ...request,
        bodyOnlyItems: ReviewPostingRoute.#bodyOnlyKeysOf(request.items),
        movedItems: keys,
        postedItems: [...keys, ...request.parkedItems],
        resource: `pulls/${request.pullRequest}/reviews`,
        send: () =>
          this.#options.client.createReview({
            ...request,
            comments: ReviewPostingRoute.#commentsOf(request.items),
          }),
        sentItems: request.items,
      });
    }
    return this.#post({
      ...request,
      bodyOnlyItems: [],
      movedItems: [],
      postedItems: request.items,
      resource: `pulls/${request.pullRequest}/reviews/${request.reviewId}/events`,
      send: () => this.#options.client.submitReview(request),
      sentItems: [],
    });
  }
}
