import type { Result } from '@tooling/lib/errors';

import type { ReviewStateReading } from './review-state-reading.mts';
import type {
  AddedItems,
  AnsweredLedger,
  OwnPendingReview,
  RoundAddition,
  RoundAnswering,
  RoundContentsData,
  RoundPosting,
  RoundPostingOptions,
  SavedLedgerError,
  StartedRound,
} from './types.mts';
import type {
  AssessedFeedbackItemRecord,
  FeedbackItemRecord,
  RenderedReviewComment,
} from '../feedback/index.mts';
import type {
  Anchor,
  Hash,
  IllegalTransition,
  ItemKey,
  NewLedgerItem,
  PendingItem,
  ReviewEvent,
} from '../ledger/index.mts';
import type { ReviewPostingItem } from '../posting/index.mts';

import { FeedbackReviewTemplate } from '../../../../config/pull-requests/feedback/rendering.mts';
import { Lazy } from '../../../base/index.mts';
import {
  FeedbackItem,
  FeedbackItems,
  FeedbackKind,
  FeedbackPlacement,
  FeedbackVerdict,
  RenderedReview,
} from '../feedback/index.mts';
import { DiffSide, HistoryKind, ItemOrigin, PendingState, WriteState } from '../ledger/index.mts';
import { FindingsTier, ViewerPending } from '../review-state/index.mts';

import {
  AdoptedFindingsLead,
  FindingsTierOfSeverity,
  FindingsTierRank,
  IsPostableOfPendingState,
  ReusesLiveRoundOfAction,
  ReviewEventOfFeedbackEvent,
  UnrecordedComposition,
} from './constants.mts';

/**
 * Owns the items and the lead section a submission round carries, from the ledger items it adds to
 * the review that posts them.
 */
export class RoundContents {
  readonly #data: RoundContentsData;
  readonly #ledgerItems = new Lazy((): readonly NewLedgerItem[] => {
    const { items } = this.#data;
    const rendered = RenderedReview.of({
      diffLines: this.#data.diffLines,
      items: items.map((item, index) => ({ id: `${index}`, item: FeedbackItem.of(item) })),
      template: FeedbackReviewTemplate.FirstReview,
    });
    return items.map((item, index): NewLedgerItem => {
      const source = { item, origin: ItemOrigin.Review } as const;
      const comment = rendered.commentOf(`${index}`);
      if (comment === undefined) {
        return { anchor: null, body: item.body, source };
      }
      switch (comment.subject) {
        case FeedbackPlacement.File:
          return { anchor: null, body: comment.body, source };
        case FeedbackPlacement.Line:
          return {
            anchor: {
              headSha: this.#data.headSha,
              line: comment.line,
              outdated: false,
              path: comment.path,
              side: DiffSide.Right,
            },
            body: comment.body,
            source,
          };
      }
    });
  });

  private constructor(data: RoundContentsData) {
    this.#data = data;
  }

  /**
   * The review event the round's findings and the ledger's pending findings call for, held at
   * `REQUEST_CHANGES` while any of the reviewer's {@link OpenEarlierFindings} remain.
   */
  public get event(): ReviewEvent {
    return ReviewEventOfFeedbackEvent[
      this.#data.openEarlierFindings.heldEventOf(
        FeedbackItems.of(
          [
            ...this.#data.items,
            ...this.#data.ledger.pendingItems.flatMap(item => RoundContents.#feedbackOf(item)),
          ].map(record => FeedbackItem.of(record)),
        ).reviewEvent,
      )
    ];
  }

  public get findings(): FindingsTier {
    return [
      ...this.#data.items.map(item => RoundContents.#tierOf(item)),
      ...this.#data.ledger.pendingItems.map(item => RoundContents.#pendingTierOf(item)),
    ].reduce<FindingsTier>(
      (highest, tier) => (FindingsTierRank[tier] > FindingsTierRank[highest] ? tier : highest),
      FindingsTier.None,
    );
  }

  public get ledgerItems(): readonly NewLedgerItem[] {
    return this.#ledgerItems.value;
  }

  /**
   * The keys of the ledger's pending items whose anchor on the new side of the diff no line of the
   * pull request's diff holds at its head, leaving out each posting item that no review carries in
   * its body alone.
   */
  public get unplacedItems(): readonly ItemKey[] {
    return this.#data.ledger.pendingItems.flatMap(item => {
      switch (item.state) {
        case PendingState.Drafted:
        case PendingState.OnGithubPending:
        case PendingState.Withheld:
          return this.#isUnplaced(item) ? [item.key] : [];
        case PendingState.Posting:
          return this.#data.ledger.carriedItemKeys.has(item.key) && this.#isUnplaced(item)
            ? [item.key]
            : [];
      }
    });
  }

  /**
   * The body of a review every one of whose findings is already posted on the pull request by hand.
   *
   * GitHub refuses to submit a review with an empty body, and the review's verdict still posts once
   * a person has posted every finding it carries.
   */
  get #adoptedBody(): string {
    const findings = this.#data.items.map(({ line, path, summary }) => {
      const place = line === undefined ? path : `${path}:${line}`;
      return `- ${summary} (\`${place}\`)`;
    });
    return [AdoptedFindingsLead, '', ...findings].join('\n');
  }

  /**
   * Resolves the tier a finding or a question counts toward.
   *
   * A refuted finding counts as a nit whatever its severity, so it never blocks, and it still posts
   * where a standing approval meets it, because a review posts every finding it formed.
   */
  static #assessedTierOf(item: AssessedFeedbackItemRecord): FindingsTier {
    switch (item.verdict) {
      case FeedbackVerdict.Confirmed:
      case FeedbackVerdict.Contested:
      case FeedbackVerdict.Latent:
      case FeedbackVerdict.Unrefuted:
        return FindingsTierOfSeverity[item.severity];
      case FeedbackVerdict.Refuted:
        return FindingsTier.Nit;
    }
  }

  static #commentIdOf(item: PendingItem): null | number {
    switch (item.state) {
      case PendingState.Drafted:
      case PendingState.Posting:
      case PendingState.Withheld:
        return null;
      case PendingState.OnGithubPending:
        return item.githubCommentId;
    }
  }

  static #feedbackOf(item: PendingItem): readonly FeedbackItemRecord[] {
    switch (item.origin) {
      case ItemOrigin.Human:
      case ItemOrigin.Migrated:
        return [];
      case ItemOrigin.Review:
        return [item.item];
    }
  }

  static #pendingTierOf(item: PendingItem): FindingsTier {
    switch (item.origin) {
      case ItemOrigin.Human:
        return FindingsTier.None;
      case ItemOrigin.Migrated:
        return FindingsTierOfSeverity[item.severity];
      case ItemOrigin.Review:
        return RoundContents.#tierOf(item.item);
    }
  }

  static #tierOf(item: FeedbackItemRecord): FindingsTier {
    switch (item.kind) {
      case FeedbackKind.Finding:
      case FeedbackKind.Question:
        return RoundContents.#assessedTierOf(item);
      case FeedbackKind.Note:
      case FeedbackKind.Proposal:
        return FindingsTier.None;
    }
  }

  /**
   * Finds the anchor whose line number counts lines at the pull request's head, or null where the
   * item has none, its anchor is outdated or its anchor was taken at another commit.
   */
  #currentAnchorOf({ anchor }: PendingItem): Anchor | null {
    return anchor === null || anchor.outdated || anchor.headSha !== this.#data.headSha
      ? null
      : anchor;
  }

  /**
   * Finds the anchor a new inline comment can be posted at, or null where no line of the pull
   * request's diff holds the item's anchor at its head.
   *
   * GitHub rejects a whole review when any one of its inline comments targets a line outside the
   * diff.
   */
  #inlineAnchorOf(item: PendingItem): Anchor | null {
    const anchor = this.#currentAnchorOf(item);
    return anchor !== null && this.#data.diffLines.get(anchor.path)?.has(anchor.line) === true
      ? anchor
      : null;
  }

  /**
   * Reports whether an item that posts with no comment is posting in a review the ledger records as
   * posted.
   *
   * GitHub keeps no comment for an item that appears only in a review's body, so the ledger's
   * recorded write is the only record that such an item was posted.
   */
  #isParked(item: PendingItem, feedback: FeedbackItemRecord): boolean {
    switch (item.state) {
      case PendingState.Drafted:
      case PendingState.OnGithubPending:
      case PendingState.Withheld:
        return false;
      case PendingState.Posting:
        switch (
          this.#placedFeedbackOf(item, feedback).placementIn(this.#data.diffLines).placement
        ) {
          case FeedbackPlacement.Body:
            return this.#isWritePosted(item.payloadHash);
          case FeedbackPlacement.File:
          case FeedbackPlacement.Line:
            return false;
        }
    }
  }

  /**
   * Reports whether an item's anchor is on the new side of the diff and no line of the pull
   * request's diff holds it at its head.
   */
  #isUnplaced(item: PendingItem): boolean {
    if (item.anchor === null) {
      return false;
    }
    switch (item.anchor.side) {
      case DiffSide.Left:
        return false;
      case DiffSide.Right:
        return this.#inlineAnchorOf(item) === null;
    }
  }

  #isWritePosted(payloadHash: Hash): boolean {
    const writeState = this.#data.ledger.writeStateOf(payloadHash);
    if (writeState === null) {
      return false;
    }
    switch (writeState) {
      case WriteState.Failed:
      case WriteState.Posting:
      case WriteState.Unknown:
        return false;
      case WriteState.Posted:
        return true;
    }
  }

  /**
   * Places a finding at its item's anchor at the pull request's head, or leaves it with no line
   * where the item has no such anchor.
   */
  #placedFeedbackOf(item: PendingItem, feedback: FeedbackItemRecord): FeedbackItem {
    const anchor = this.#currentAnchorOf(item);
    return FeedbackItem.of(
      anchor === null
        ? { ...feedback, line: undefined }
        : { ...feedback, line: anchor.line, path: anchor.path },
    );
  }

  #postingItemOf(
    item: PendingItem,
    rendered: RenderedReviewComment | undefined,
  ): ReviewPostingItem {
    if (rendered === undefined) {
      return { comment: null, key: item.key };
    }
    const body = this.#data.ledger.bodyOf(item.key);
    if (body === null) {
      throw new Error(`The ledger holds no body for its pending item ${item.key}.`);
    }
    const anchor = this.#inlineAnchorOf(item);
    return {
      comment:
        anchor === null
          ? { body, path: rendered.path, subject: FeedbackPlacement.File }
          : {
              body,
              line: anchor.line,
              path: anchor.path,
              side: anchor.side,
              subject: FeedbackPlacement.Line,
            },
      key: item.key,
    };
  }

  #startedRound({ context, plan, post }: RoundAddition): Result<StartedRound, IllegalTransition> {
    const { ledger } = this.#data;
    const live = ledger.latestLiveRound;
    if (live !== null && ReusesLiveRoundOfAction[plan]) {
      return { data: { ledger, round: live.id } };
    }
    const started = ledger.startRound({
      filePatchIds: context.patchIds.filePatchIds,
      mergeBaseSha: context.patchIds.mergeBaseSha,
      mode: context.request.mode,
      permission: {
        allowed: true,
        forced: context.request.force,
        pinnedHeadSha: context.reading.headSha,
        reason: plan,
      },
      post,
      prPatchId: context.patchId,
      reviewedHeadSha: context.reading.headSha,
      selection: context.request.selection,
    });
    const round = started.record.rounds.at(-1);
    /* istanbul ignore if -- unreachable by construction: startRound appends the round this reads
       back, so it is absent only where the ledger breaks that invariant. */
    if (round === undefined) {
      throw new Error('The ledger recorded no round for the round it started.');
    }
    if (live === null) {
      return { data: { ledger: started, round: round.id } };
    }
    const superseded = started.supersede(live.id, { by: round.id });
    if (superseded.error) {
      return { error: superseded.error };
    }
    return { data: { ledger: superseded.data, round: round.id } };
  }

  #unpostedBodyOf(
    rendered: string,
    {
      lead,
      offeredKeys,
      round,
    }: Pick<RoundContentsData, 'lead'> & Pick<RoundPostingOptions, 'offeredKeys' | 'round'>,
  ): string {
    if (this.#data.items.length > 0) {
      return offeredKeys?.length === 0
        ? [...(lead === undefined ? [] : [lead.body]), this.#adoptedBody].join('\n\n')
        : '';
    }
    return this.#data.ledger.pendingItems.some(item => item.round === round) ? '' : rendered;
  }

  public static of(data: RoundContentsData): RoundContents {
    return new RoundContents(data);
  }

  /**
   * Adds the submission's items, and its lead section where it carries one, to the round the
   * addition starts or reuses.
   */
  public addedRound(addition: RoundAddition): Result<AddedItems, IllegalTransition> {
    const started = this.#startedRound(addition);
    if (started.error) {
      return { error: started.error };
    }
    const offered = (
      this.#data.lead === undefined
        ? started.data.ledger
        : started.data.ledger.recordLead(started.data.round, this.#data.lead)
    ).addItemsOnce(started.data.round, this.ledgerItems);
    /* istanbul ignore if -- unreachable by construction: the round is the live one, which is
       forming, held locally or pending, or the one just started, and each of those admits items. */
    if (offered.error) {
      return { error: offered.error };
    }
    const ledger = offered.data.ledger.adoptingDrafted(
      addition.context.reading.snapshotOf(addition.context.patchId),
    );
    const stillPending = new Set(ledger.pendingItems.map(({ key }) => key));
    return {
      data: {
        keys: offered.data.added,
        ledger,
        offeredKeys: offered.data.keys.filter(key => stillPending.has(key)),
        round: started.data.round,
      },
    };
  }

  public answered({ round, unanswered }: RoundAnswering): Result<AnsweredLedger, SavedLedgerError> {
    const recorded = this.#data.ledger.recordComposition(round, {
      ...(this.#data.ledger.record.rounds.find(({ id }) => id === round)?.composition ??
        UnrecordedComposition),
      unansweredQuestions: unanswered.count,
    });
    if (recorded.error) {
      return { error: recorded.error };
    }
    const saved = recorded.data.save();
    if (saved.error) {
      return { error: saved.error };
    }
    return { data: { ledger: saved.data, unanswered: unanswered.lines } };
  }

  public ownPendingReviewOf(reading: ReviewStateReading): null | OwnPendingReview {
    const review = reading.pendingReview;
    if (review === null) {
      return null;
    }
    switch (
      reading.pendingOf({
        claimedCommentIds: this.#data.ledger.reviewClaimedCommentIds,
        recordedReviewIds: this.#data.ledger.recordedReviewIds,
      })
    ) {
      case ViewerPending.HumanNotes:
      case ViewerPending.None:
        return null;
      case ViewerPending.ReviewItems: {
        const commentIds = new Set(review.comments.map(({ id }) => id));
        const carried = this.#data.ledger.itemsCarriedBy(review.id);
        return {
          items: this.#data.ledger.pendingItems.flatMap(item => {
            const commentId = RoundContents.#commentIdOf(item);
            return carried.has(item.key) || (commentId !== null && commentIds.has(commentId))
              ? [item.key]
              : [];
          }),
          reviewId: review.id,
        };
      }
    }
  }

  /**
   * Builds the review a round posts, whose body opens with the lead section the round recorded.
   */
  public postingOf({ newKeys, offeredKeys, reading, round }: RoundPostingOptions): RoundPosting {
    const existingReview = this.ownPendingReviewOf(reading);
    const onExistingReview = new Set(existingReview?.items);
    const posted = this.#data.ledger.pendingItems.flatMap(item =>
      RoundContents.#feedbackOf(item).flatMap(feedback => {
        const isOnReview = onExistingReview.has(item.key);
        const isParked = !isOnReview && this.#isParked(item, feedback);
        return item.round === round &&
          (isOnReview || isParked || IsPostableOfPendingState[item.state])
          ? [{ feedback, isParked, item }]
          : [];
      }),
    );
    const isReReview = this.#data.ledger.record.rounds.some(
      ({ history, id }) =>
        id !== round && history.some(({ kind }) => kind === HistoryKind.Submitted),
    );
    const lead = this.#data.ledger.record.rounds.find(({ id }) => id === round)?.lead;
    const rendered = RenderedReview.of({
      diffLines: this.#data.diffLines,
      items: posted.map(({ feedback, item }) => ({
        id: item.key,
        isNew: newKeys.has(item.key),
        item: this.#placedFeedbackOf(item, feedback),
      })),
      lead,
      template: isReReview ? FeedbackReviewTemplate.ReReview : FeedbackReviewTemplate.FirstReview,
    });
    const items = posted.flatMap(({ isParked, item }) =>
      isParked ? [] : [this.#postingItemOf(item, rendered.commentOf(item.key))],
    );
    return {
      body:
        posted.length > 0
          ? rendered.body
          : this.#unpostedBodyOf(rendered.body, { lead, offeredKeys, round }),
      existingReview,
      isOnExistingReview:
        existingReview !== null && items.every(({ key }) => onExistingReview.has(key)),
      items,
      parkedItems: posted.flatMap(({ isParked, item }) => (isParked ? [item.key] : [])),
      strandedItems: posted.flatMap(({ item }) =>
        RoundContents.#commentIdOf(item) !== null && !onExistingReview.has(item.key)
          ? [item.key]
          : [],
      ),
    };
  }
}
