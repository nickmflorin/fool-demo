import { DateTime as LuxonDateTime } from 'luxon';

import type {
  CommentAdoption,
  GithubComment,
  GithubReview,
  Hash,
  HistoryEvent,
  HistoryEventBase,
  HumanItems,
  ItemKey,
  LedgerChangesData,
  LocatedGithubComment,
  PendingItem,
  PendingItemIn,
  PlacedCommentAdoption,
  PostedStub,
  ReconcileOutcome,
  ReconcilerContext,
  ReconciliationFinding,
  ReviewLedgerRecord,
  RoundId,
  SubmittedCommentAdoption,
  SubmittedGithubReview,
  Timestamp,
} from './types/index.mts';

import { PostingStaleAfterMs } from '../../../../config/pull-requests/ledger.mts';

import {
  ClosedState,
  GithubReviewState,
  HistoryKind,
  PendingState,
  ReconciliationSignal,
} from './enums.mts';
import { contentHashOf, isSameAnchor, ledgerTimestampOf, replyKeyOf } from './items.mts';
import { LedgerChanges } from './ledger-changes.mts';
import { LedgerClosedItem } from './ledger-closed-item.mts';
import { LedgerPendingItem } from './ledger-pending-item.mts';
import { LedgerPostedStub } from './ledger-posted-stub.mts';
import { LedgerRecord } from './ledger-record.mts';
import { ExpectsReviewOfState, TracksHeadOfState } from './transitions.mts';

const SignalOfUnrecordedReview = {
  [GithubReviewState.Pending]: ReconciliationSignal.UnknownPendingReview,
  [GithubReviewState.Submitted]: ReconciliationSignal.ForeignComment,
} as const satisfies Record<GithubReviewState, ReconciliationSignal>;

interface StubContext {
  readonly comment: GithubComment;
  readonly stub: PostedStub;
}

interface StubCheck {
  readonly applies: (context: StubContext) => boolean;
  readonly signal: ReconciliationSignal;
}

const StubChecks: readonly StubCheck[] = [
  {
    applies: ({ comment, stub }) => contentHashOf(comment.body) !== stub.contentHash,
    signal: ReconciliationSignal.BodyChanged,
  },
  {
    applies: ({ comment, stub }) =>
      comment.threadId !== null &&
      stub.replyState !== null &&
      replyKeyOf(comment.replyState) !== replyKeyOf(stub.replyState),
    signal: ReconciliationSignal.ThreadStateChanged,
  },
];

interface ItemSubmission<Review extends GithubReview = SubmittedGithubReview> {
  readonly item: PendingItem;
  readonly review: Review;
}

interface ForeignComments<Comment extends GithubComment> {
  readonly comments: readonly Comment[];
  readonly humanItemsOf: (
    keyed: readonly (readonly [ItemKey, Comment])[],
    round: RoundId,
  ) => HumanItems;
  readonly review: GithubReview;
}

interface ReconcilerLookups {
  readonly byId: ReadonlyMap<number, LocatedGithubComment>;
  readonly comments: readonly LocatedGithubComment[];
}

interface Progress {
  readonly changes: LedgerChangesData;
  readonly findings: readonly ReconciliationFinding[];
}

interface StubPlacement {
  readonly comments: readonly LocatedGithubComment[];
  readonly stubs: readonly PostedStub[];
}

const placementKeyOf = (githubReviewId: number, contentHash: Hash): `${number}:${Hash}` =>
  `${githubReviewId}:${contentHash}`;

const withRecord = (progress: Progress, record: ReviewLedgerRecord): Progress => ({
  ...progress,
  changes: { ...progress.changes, record },
});

const withFinding = (progress: Progress, finding: ReconciliationFinding): Progress => ({
  ...progress,
  findings: [...progress.findings, finding],
});

const findingOf = (item: PendingItem, signal: ReconciliationSignal): ReconciliationFinding => ({
  items: [item.key],
  round: item.round,
  signal,
});

const isReviewMissing = ({ signal }: ReconciliationFinding): boolean =>
  signal === ReconciliationSignal.ReviewMissing;

/**
 * Brings a ledger in line with what GitHub reports and records each discrepancy it found.
 *
 * The reconciler also adopts, for a drafted item, the viewer's comment that matches it by content
 * and anchor, reclaiming a comment the ledger holds only as a person's own. A finding is posted by
 * hand when GitHub's secondary rate limit refuses the recorded route, so a drafted item's comment
 * can reach GitHub without the ledger's own post.
 *
 * GitHub's response to a created review names none of its comments' ids, so the reconciler locates
 * a posted item the ledger holds with no comment by its content alone, and leaves it unplaced in
 * three cases:
 *
 * 1. Two items or two comments of the review share that content, which cannot tell them apart.
 * 2. GitHub reports the comment in no thread, and a later read can still place it in one.
 * 3. The item was posted only in its review's body, for which GitHub keeps no comment.
 *
 * By product decision, nothing may be lost to an inconclusive read, so the reconciler acts on an
 * item's comment that the snapshot lacks only where {@link GithubSnapshot.isComplete} holds, and a
 * missing comment never removes an item's body. An item whose pending or carrying review is gone
 * is the exception, and returns to drafted with no such check, which loses nothing either.
 */
export class LedgerReconciler {
  readonly #at: Timestamp;
  readonly #context: ReconcilerContext;
  readonly #lookups: ReconcilerLookups;

  private constructor(context: ReconcilerContext, lookups: ReconcilerLookups) {
    this.#at = ledgerTimestampOf(context.now);
    this.#context = context;
    this.#lookups = lookups;
  }

  get #base(): HistoryEventBase {
    return {
      at: this.#at,
      headSha: this.#context.snapshot.headSha,
      session: this.#context.session,
    };
  }

  static #placedStubsOf({
    comments,
    stubs,
  }: StubPlacement): readonly (readonly [ItemKey, PostedStub])[] {
    const stub = stubs.at(0);
    const match = comments.at(0);
    if (stubs.length !== 1 || comments.length !== 1 || stub === undefined || match === undefined) {
      return [];
    }
    if (match.comment.threadId === null) {
      return [];
    }
    return [
      [
        stub.key,
        { ...stub, location: { commentId: match.comment.id, threadId: match.comment.threadId } },
      ],
    ];
  }

  static #unlocatedStubsOf(record: ReviewLedgerRecord): readonly PostedStub[] {
    const bodyOnly = new Set(
      record.rounds.flatMap(({ history }) =>
        history.flatMap(event =>
          event.kind === HistoryKind.Posting ? (event.bodyOnlyItems ?? []) : [],
        ),
      ),
    );
    return record.closed.flatMap(item => {
      const { postedStub } = LedgerClosedItem.of(item);
      return postedStub !== null && postedStub.location === null && !bodyOnly.has(postedStub.key)
        ? [postedStub]
        : [];
    });
  }

  #adopted(progress: Progress, { comment, item, review }: CommentAdoption): Progress {
    switch (review.state) {
      case GithubReviewState.Pending:
        return this.#joinedPending(progress, { comment, item, review });
      case GithubReviewState.Submitted:
        return this.#confirmedPosted(progress, { comment, item, review });
    }
  }

  #adoptedDraftedItem(
    progress: Progress,
    item: PendingItemIn<typeof PendingState.Drafted>,
  ): Progress {
    const unclaimed = this.#unclaimedMatchOf(progress.changes.record, item);
    if (unclaimed !== undefined) {
      return this.#adoptedDraftedMatch(progress, { ...unclaimed, item });
    }
    const reclaimed = this.#unclaimedMatchOf(
      LedgerRecord.of(progress.changes.record).withoutHumanItems.data,
      item,
    );
    if (reclaimed === undefined) {
      return progress;
    }
    const released: Progress = {
      ...progress,
      changes: LedgerChanges.of(progress.changes).withCommentClaimReleased(reclaimed.comment.id)
        .data,
    };
    const adopted = this.#adoptedDraftedMatch(released, { ...reclaimed, item });
    const adoptedItem = adopted.changes.record.pending.find(({ key }) => key === item.key);
    const isStillDrafted = adoptedItem?.state === PendingState.Drafted;
    return isStillDrafted ? progress : adopted;
  }

  #adoptedDraftedItems(progress: Progress): Progress {
    return progress.changes.record.pending
      .filter(item => item.state === PendingState.Drafted)
      .reduce((current, item) => this.#adoptedDraftedItem(current, item), progress);
  }

  #adoptedDraftedMatch(progress: Progress, { comment, item, review }: CommentAdoption): Progress {
    const isFromOutside = this.#isFromOutside(progress.changes.record, { comment, item, review });
    switch (review.state) {
      case GithubReviewState.Pending:
        return this.#joinedPending(progress, { comment, isFromOutside, item, review });
      case GithubReviewState.Submitted:
        return LedgerRecord.of(progress.changes.record).roundOf(item.round).githubReviewId ===
          review.id
          ? this.#confirmedPosted(progress, { comment, isFromOutside, item, review })
          : this.#postedOutsideRound(progress, { comment, item, review });
    }
  }

  /**
   * Settles an item whose posted review carries it with no comment of its own.
   *
   * GitHub keeps no comment for a finding listed only in a review's body, so the review itself is
   * all that shows the finding is posted, however long ago the post was made.
   */
  #carriedItem(progress: Progress, { item, review }: ItemSubmission<GithubReview>): Progress {
    switch (review.state) {
      case GithubReviewState.Pending:
        return progress;
      case GithubReviewState.Submitted: {
        const record = LedgerRecord.of(progress.changes.record).withPendingItemClosed(
          LedgerPendingItem.of(item).closed({
            at: this.#at,
            status: {
              closedAs: ClosedState.Posted,
              githubReviewId: review.id,
              location: null,
              replyState: null,
            },
          }),
        );
        return withRecord(progress, this.#withSubmission(record.data, { item, review }));
      }
    }
  }

  /**
   * Returns a posting item to drafts once the review that carries it in its body is missing from
   * GitHub, and reports the review missing for the item's round.
   *
   * A pending review can be deleted on GitHub outside this tool, and the deletion takes with it the
   * only sign that the item was posted.
   */
  #carryingReviewGone(
    progress: Progress,
    item: PendingItemIn<typeof PendingState.Posting>,
  ): Progress {
    const record = LedgerRecord.of(progress.changes.record).withPendingItemReplaced(
      LedgerPendingItem.of(item).withStatus({ state: PendingState.Drafted }),
    );
    const reported = progress.findings.find(
      finding => isReviewMissing(finding) && finding.round === item.round,
    );
    if (reported === undefined) {
      return withFinding(
        withRecord(progress, record.data),
        findingOf(item, ReconciliationSignal.ReviewMissing),
      );
    }
    return {
      changes: { ...progress.changes, record: record.data },
      findings: progress.findings.map(finding =>
        finding === reported ? { ...finding, items: [...finding.items, item.key] } : finding,
      ),
    };
  }

  /**
   * Closes an adopted item as posted, at the comment and the thread that carry it.
   */
  #closedAsPosted(
    record: ReviewLedgerRecord,
    { adoption: { comment, item, review }, feedback, threadId }: PlacedCommentAdoption,
  ): ReviewLedgerRecord {
    return LedgerRecord.of(record).withPendingItemClosed(
      LedgerPendingItem.of(item).closed({
        at: this.#at,
        status: {
          closedAs: ClosedState.Posted,
          githubReviewId: review.id,
          item: feedback,
          location: { commentId: comment.id, threadId },
          replyState: comment.replyState,
        },
      }),
    ).data;
  }

  #confirmedPosted(
    progress: Progress,
    { comment, isFromOutside, item, review }: SubmittedCommentAdoption,
  ): Progress {
    if (comment.threadId === null) {
      return this.#submittedUnplaced(progress, { comment, item, review });
    }
    const isFeedbackKept = isFromOutside === true || item.isAdoptedFromOutside === true;
    const closed = this.#closedAsPosted(progress.changes.record, {
      adoption: { comment, item, review },
      feedback: isFeedbackKept ? item.item : undefined,
      threadId: comment.threadId,
    });
    const record = comment.isReply
      ? LedgerRecord.of(closed).withRoundEvent({
          event: { ...this.#base, items: [item.key], kind: HistoryKind.Replied },
          round: item.round,
        }).data
      : this.#withSubmission(closed, { item, review });
    return {
      ...progress,
      changes: LedgerChanges.of({ ...progress.changes, record }).withItemBodyRemoved(item.key).data,
    };
  }

  #finished(progress: Progress): ReconcileOutcome {
    const latest = progress.changes.record.rounds.at(-1);
    const record: ReviewLedgerRecord = {
      ...progress.changes.record,
      lastReconciled: {
        at: this.#at,
        githubUpdatedAt: this.#context.snapshot.updatedAt,
        headSha: this.#context.snapshot.headSha,
      },
    };
    return {
      changes: {
        ...progress.changes,
        record:
          latest === undefined
            ? record
            : LedgerRecord.of(record).withRoundEvent({
                event: { ...this.#base, findings: progress.findings, kind: HistoryKind.Reconciled },
                round: latest.id,
              }).data,
      },
      findings: progress.findings,
    };
  }

  #foreignComments(progress: Progress): Progress {
    return this.#context.snapshot.reviews.reduce(
      (current, review) => this.#foreignOf(current, review),
      progress,
    );
  }

  #foreignIn<Comment extends GithubComment>(
    progress: Progress,
    { comments, humanItemsOf, review }: ForeignComments<Comment>,
  ): Progress {
    if (comments.length === 0) {
      return progress;
    }
    const recording = progress.changes.record.rounds.find(
      ({ githubReviewId }) => githubReviewId === review.id,
    );
    const signal =
      recording === undefined
        ? SignalOfUnrecordedReview[review.state]
        : ReconciliationSignal.ForeignComment;
    const round = recording ?? progress.changes.record.rounds.at(-1);
    if (round === undefined) {
      return withFinding(progress, { items: [], round: null, signal });
    }
    const keyed = LedgerRecord.of(progress.changes.record).keyedItemsIn({
      round: round.id,
      values: comments,
    });
    const items = keyed.map(([key]) => key);
    const { data } = LedgerChanges.of(progress.changes).withHumanItems(
      humanItemsOf(keyed, round.id),
    );
    return withFinding(
      {
        ...progress,
        changes: {
          ...data,
          record: LedgerRecord.of(data.record).withRoundEvent({
            event: { ...this.#base, items, kind: HistoryKind.ItemsAdded },
            round: round.id,
          }).data,
        },
      },
      { items, round: round.id, signal },
    );
  }

  /**
   * Records the comments of a review that the ledger does not claim as foreign, leaving a submitted
   * review's comment that GitHub reports in no thread for a later read.
   *
   * GitHub can report a submitted review's comment in no thread at first and place it in one on a
   * later read, which adopts it.
   */
  #foreignOf(progress: Progress, review: GithubReview): Progress {
    const { claimedCommentIds } = LedgerRecord.of(progress.changes.record);
    switch (review.state) {
      case GithubReviewState.Pending:
        return this.#foreignIn(progress, {
          comments: review.comments.filter(({ id }) => !claimedCommentIds.has(id)),
          humanItemsOf: (keyed, round) => ({
            keyed,
            round,
            state: GithubReviewState.Pending,
          }),
          review,
        });
      case GithubReviewState.Submitted:
        return this.#foreignIn(progress, {
          comments: review.comments.flatMap(comment =>
            claimedCommentIds.has(comment.id) || comment.threadId === null
              ? []
              : [{ ...comment, threadId: comment.threadId }],
          ),
          humanItemsOf: (keyed, round) => ({
            at: this.#at,
            githubReviewId: review.id,
            keyed,
            round,
            state: GithubReviewState.Submitted,
          }),
          review,
        });
    }
  }

  /**
   * Reports whether the review an adopted comment sits in is one a person made, rather than the
   * round's own review.
   */
  #isFromOutside(record: ReviewLedgerRecord, { item, review }: CommentAdoption): boolean {
    if (LedgerRecord.of(record).roundOf(item.round).githubReviewId !== review.id) {
      return true;
    }
    const commentIds = new Set(review.comments.map(({ id }) => id));
    return (
      record.pending.some(
        ({ githubCommentId, isAdoptedFromOutside }) =>
          isAdoptedFromOutside === true && commentIds.has(githubCommentId),
      ) ||
      record.closed.some(closedItem => {
        const { postedStub } = LedgerClosedItem.of(closedItem);
        return postedStub?.item !== undefined && postedStub.githubReviewId === review.id;
      })
    );
  }

  #joinedPending(
    progress: Progress,
    { comment, isFromOutside, item, review }: CommentAdoption,
  ): Progress {
    const { githubReviewId } = LedgerRecord.of(progress.changes.record).roundOf(item.round);
    const status = { githubCommentId: comment.id, state: PendingState.OnGithubPending } as const;
    const record = LedgerRecord.of(progress.changes.record).withPendingItemReplaced(
      LedgerPendingItem.of(item).withStatus(
        isFromOutside === true ? { ...status, isAdoptedFromOutside: true } : status,
      ),
    );
    return withRecord(
      progress,
      githubReviewId === review.id
        ? record.data
        : record.withRoundEvent({
            event: { ...this.#base, githubReviewId: review.id, kind: HistoryKind.PendingCreated },
            round: item.round,
          }).data,
    );
  }

  #locatedStubs(progress: Progress): Progress {
    const { claimedCommentIds } = LedgerRecord.of(progress.changes.record);
    const commentsByPlacement = Map.groupBy(
      this.#lookups.comments.filter(({ comment }) => !claimedCommentIds.has(comment.id)),
      ({ comment, review }) => placementKeyOf(review.id, contentHashOf(comment.body)),
    );
    const located = new Map(
      [
        ...Map.groupBy(
          LedgerReconciler.#unlocatedStubsOf(progress.changes.record),
          ({ contentHash, githubReviewId }) => placementKeyOf(githubReviewId, contentHash),
        ),
      ].flatMap(([placement, stubs]) =>
        LedgerReconciler.#placedStubsOf({
          comments: commentsByPlacement.get(placement) ?? [],
          stubs,
        }),
      ),
    );
    return withRecord(progress, {
      ...progress.changes.record,
      closed: progress.changes.record.closed.map(item => located.get(item.key) ?? item),
    });
  }

  #missingComment(progress: Progress, item: PendingItem): Progress {
    const { history } = LedgerRecord.of(progress.changes.record).roundOf(item.round);
    const rebuild = history.findLast(event => event.kind === HistoryKind.PendingRebuilt);
    const finding = findingOf(item, ReconciliationSignal.CommentMissing);
    if (rebuild?.items.includes(item.key) === true) {
      const record = LedgerRecord.of(progress.changes.record).withPendingItemReplaced(
        LedgerPendingItem.of(item).withStatus({ state: PendingState.Drafted }),
      );
      return withFinding(withRecord(progress, record.data), finding);
    }
    const record = LedgerRecord.of(progress.changes.record).withPendingItemClosed(
      LedgerPendingItem.of(item).deletedOnGithub(this.#at),
    );
    return withFinding(withRecord(progress, record.data), finding);
  }

  /**
   * Drops a posted item whose comment GitHub no longer holds, as deleted on GitHub, and reports the
   * comment missing.
   */
  #missingPostedComment(progress: Progress, stub: PostedStub): Progress {
    const dropped = LedgerPostedStub.of(stub).deletedOnGithub(this.#at);
    const record: ReviewLedgerRecord = {
      ...progress.changes.record,
      closed: progress.changes.record.closed.map(item => (item.key === stub.key ? dropped : item)),
    };
    return withFinding(withRecord(progress, record), {
      items: [stub.key],
      round: stub.round,
      signal: ReconciliationSignal.CommentMissing,
    });
  }

  #missingReview(progress: Progress, id: RoundId): Progress {
    const returned = new Set(
      progress.changes.record.pending.flatMap(item =>
        item.round === id && item.state === PendingState.OnGithubPending ? [item.key] : [],
      ),
    );
    const record: ReviewLedgerRecord = {
      ...progress.changes.record,
      pending: progress.changes.record.pending.map(item =>
        returned.has(item.key)
          ? LedgerPendingItem.of(item).withStatus({ state: PendingState.Drafted })
          : item,
      ),
      rounds: progress.changes.record.rounds.map(round =>
        round.id === id ? { ...round, githubReviewId: null } : round,
      ),
    };
    return withFinding(withRecord(progress, record), {
      items: [...returned],
      round: id,
      signal: ReconciliationSignal.ReviewMissing,
    });
  }

  #missingReviews(progress: Progress): Progress {
    const reviewIds = new Set(this.#context.snapshot.reviews.map(({ id }) => id));
    return progress.changes.record.rounds
      .filter(
        round =>
          round.githubReviewId !== null &&
          ExpectsReviewOfState[round.state] &&
          !reviewIds.has(round.githubReviewId),
      )
      .reduce((current, round) => this.#missingReview(current, round.id), progress);
  }

  #movedHead(progress: Progress): Progress {
    const latest = progress.changes.record.rounds.at(-1);
    const { headSha, patchId } = this.#context.snapshot;
    if (
      patchId === null ||
      latest === undefined ||
      !TracksHeadOfState[latest.state] ||
      latest.reviewedHeadSha === headSha
    ) {
      return progress;
    }
    const isRecorded = latest.history.some(
      event => event.kind === HistoryKind.HeadMoved && event.headSha === headSha,
    );
    if (isRecorded && latest.prPatchId !== patchId) {
      return progress;
    }
    const event: HistoryEvent =
      latest.prPatchId === patchId
        ? { ...this.#base, kind: HistoryKind.Rebased, newHeadSha: headSha, newPatchId: patchId }
        : { ...this.#base, kind: HistoryKind.HeadMoved, previousHeadSha: latest.reviewedHeadSha };
    return withFinding(
      withRecord(
        progress,
        LedgerRecord.of(progress.changes.record).withRoundEvent({ event, round: latest.id }).data,
      ),
      { items: [], round: latest.id, signal: ReconciliationSignal.HeadMoved },
    );
  }

  #pendingComment(
    progress: Progress,
    item: PendingItemIn<typeof PendingState.OnGithubPending>,
  ): Progress {
    const located = this.#lookups.byId.get(item.githubCommentId);
    if (located === undefined) {
      return this.#context.snapshot.isComplete ? this.#missingComment(progress, item) : progress;
    }
    if (located.review.state === GithubReviewState.Submitted) {
      return this.#confirmedPosted(progress, { ...located, item, review: located.review });
    }
    const contentHash = contentHashOf(located.comment.body);
    const record = LedgerRecord.of(progress.changes.record).withPendingItemReplaced({
      ...item,
      anchor: located.comment.anchor ?? item.anchor,
      contentHash,
    });
    if (contentHash === item.contentHash) {
      return withRecord(progress, record.data);
    }
    return withFinding(
      {
        ...progress,
        changes: LedgerChanges.of({ ...progress.changes, record: record.data }).withItemBodies([
          [item.key, located.comment.body],
        ]).data,
      },
      findingOf(item, ReconciliationSignal.BodyChanged),
    );
  }

  #pendingComments(progress: Progress): Progress {
    return progress.changes.record.pending
      .filter(item => item.state === PendingState.OnGithubPending)
      .reduce((current, item) => this.#pendingComment(current, item), progress);
  }

  /**
   * Closes a drafted item as posted from its comment in a submitted review other than its round's
   * own, keeping the item's feedback and leaving the round's state and review as they were.
   */
  #postedOutsideRound(
    progress: Progress,
    { comment, item, review }: SubmittedCommentAdoption,
  ): Progress {
    if (comment.threadId === null) {
      return progress;
    }
    const record = LedgerRecord.of(
      this.#closedAsPosted(progress.changes.record, {
        adoption: { comment, item, review },
        feedback: item.item,
        threadId: comment.threadId,
      }),
    ).withRoundEvent({
      event: {
        ...this.#base,
        githubReviewId: review.id,
        items: [item.key],
        kind: HistoryKind.AdoptedFromOutsideReview,
      },
      round: item.round,
    });
    return {
      ...progress,
      changes: LedgerChanges.of({ ...progress.changes, record: record.data }).withItemBodyRemoved(
        item.key,
      ).data,
    };
  }

  #postedStub(progress: Progress, stub: PostedStub): Progress {
    if (stub.location === null) {
      return progress;
    }
    const located = this.#lookups.byId.get(stub.location.commentId);
    if (located === undefined) {
      return this.#context.snapshot.isComplete
        ? this.#missingPostedComment(progress, stub)
        : progress;
    }
    const record: ReviewLedgerRecord = {
      ...progress.changes.record,
      closed: progress.changes.record.closed.map(item =>
        item.key === stub.key
          ? {
              ...stub,
              contentHash: contentHashOf(located.comment.body),
              replyState:
                located.comment.threadId === null ? stub.replyState : located.comment.replyState,
            }
          : item,
      ),
    };
    return {
      changes: LedgerChanges.of({ ...progress.changes, record }).withItemBodyRemoved(stub.key).data,
      findings: [
        ...progress.findings,
        ...StubChecks.filter(({ applies }) => applies({ comment: located.comment, stub })).map(
          ({ signal }) => ({ items: [stub.key], round: stub.round, signal }),
        ),
      ],
    };
  }

  #postedStubs(progress: Progress): Progress {
    return progress.changes.record.closed.reduce((current, item) => {
      const { postedStub } = LedgerClosedItem.of(item);
      return postedStub === null ? current : this.#postedStub(current, postedStub);
    }, progress);
  }

  #postingAgeOf(record: ReviewLedgerRecord, key: ItemKey): number {
    const posting = record.rounds
      .flatMap(({ history }) => history)
      .findLast(event => event.kind === HistoryKind.Posting && event.items.includes(key));
    return posting === undefined
      ? Number.POSITIVE_INFINITY
      : this.#context.now.diff(LuxonDateTime.fromISO(posting.at, { zone: 'utc' })).toMillis();
  }

  #postingItem(progress: Progress, item: PendingItemIn<typeof PendingState.Posting>): Progress {
    const isStale = this.#postingAgeOf(progress.changes.record, item.key) > PostingStaleAfterMs;
    const located = this.#unclaimedMatchOf(progress.changes.record, item);
    const carrierId = LedgerRecord.of(progress.changes.record).carryingReviewIdOf(item);
    if (located === undefined && carrierId !== null) {
      const carrier = this.#context.snapshot.reviews.find(({ id }) => id === carrierId);
      return carrier === undefined
        ? this.#carryingReviewGone(progress, item)
        : this.#carriedItem(progress, { item, review: carrier });
    }
    if (!isStale) {
      return located === undefined ? progress : this.#adopted(progress, { ...located, item });
    }
    const settled =
      located === undefined
        ? withRecord(
            progress,
            LedgerRecord.of(progress.changes.record).withPendingItemReplaced(
              LedgerPendingItem.of(item).withStatus({ state: PendingState.Drafted }),
            ).data,
          )
        : this.#adopted(progress, { ...located, item });
    return withFinding(settled, findingOf(item, ReconciliationSignal.StalePosting));
  }

  #postingItems(progress: Progress): Progress {
    return progress.changes.record.pending
      .filter(item => item.state === PendingState.Posting)
      .reduce((current, item) => this.#postingItem(current, item), progress);
  }

  /**
   * Records the submission of an item whose comment GitHub reports in no thread, unless the comment
   * is a reply, and leaves the item pending.
   *
   * GitHub can report a submitted review's comment in no thread at first and place it in one on a
   * later read, which closes the item. The submission is recorded at whichever read comes first,
   * and never again.
   */
  #submittedUnplaced(
    progress: Progress,
    { comment, item, review }: SubmittedCommentAdoption,
  ): Progress {
    return comment.isReply
      ? progress
      : withRecord(progress, this.#withSubmission(progress.changes.record, { item, review }));
  }

  /**
   * Finds a comment no item claims that holds an item's content and sits where the item does.
   *
   * GitHub reads a file-level comment back with no line, so a comment with no anchor is matched on
   * its content alone.
   */
  #unclaimedMatchOf(
    record: ReviewLedgerRecord,
    item: PendingItem,
  ): LocatedGithubComment | undefined {
    const { claimedCommentIds } = LedgerRecord.of(record);
    return this.#lookups.comments.find(
      ({ comment }) =>
        !claimedCommentIds.has(comment.id) &&
        contentHashOf(comment.body) === item.contentHash &&
        (comment.threadId === null ||
          comment.anchor === null ||
          isSameAnchor(comment.anchor, item.anchor)),
    );
  }

  #withSubmission(
    record: ReviewLedgerRecord,
    { item, review }: ItemSubmission,
  ): ReviewLedgerRecord {
    const { history } = LedgerRecord.of(record).roundOf(item.round);
    const isRecorded = history.some(
      event => event.kind === HistoryKind.Submitted && event.githubReviewId === review.id,
    );
    return isRecorded
      ? record
      : LedgerRecord.of(record).withRoundEvent({
          event: {
            ...this.#base,
            event: review.event,
            githubReviewId: review.id,
            items: [item.key],
            kind: HistoryKind.Submitted,
          },
          round: item.round,
        }).data;
  }

  public static of(context: ReconcilerContext): LedgerReconciler {
    const comments = context.snapshot.reviews.flatMap(review =>
      review.comments.map(comment => ({ comment, review })),
    );
    return new LedgerReconciler(context, {
      byId: new Map(comments.map(located => [located.comment.id, located])),
      comments,
    });
  }

  /**
   * Adopts, for each drafted item, the viewer's comment that matches it by content and anchor, and
   * reconciles nothing else.
   */
  public adoptDrafted(changes: LedgerChangesData): LedgerChangesData {
    return this.#adoptedDraftedItems({ changes, findings: [] }).changes;
  }

  public reconcile(changes: LedgerChangesData): ReconcileOutcome {
    const steps = [
      (progress: Progress) => this.#movedHead(progress),
      (progress: Progress) => this.#missingReviews(progress),
      (progress: Progress) => this.#postingItems(progress),
      (progress: Progress) => this.#pendingComments(progress),
      (progress: Progress) => this.#locatedStubs(progress),
      (progress: Progress) => this.#postedStubs(progress),
      (progress: Progress) => this.#adoptedDraftedItems(progress),
      (progress: Progress) => this.#foreignComments(progress),
    ];
    return this.#finished(
      steps.reduce<Progress>((progress, step) => step(progress), { changes, findings: [] }),
    );
  }
}
