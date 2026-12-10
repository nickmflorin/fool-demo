import type { Result } from '@tooling/lib/errors';

import type { CollectedItem, FeedbackAnchor, InventoryItem } from './inventory.mts';
import type {
  FeedbackCommentInput,
  FeedbackInventoryReading,
  FeedbackInventoryReadOptions,
  FeedbackNote,
  FeedbackPendingCommentInput,
  FeedbackReviewInput,
  FeedbackThreadInput,
  FeedbackUnattributed,
  FilteredItem,
  IFeedbackInventory,
  PendingAttribution,
  PlacedReviewRow,
  PullRequestFeedbackInput,
  ReviewRowItemOptions,
  SkippedFeedbackItem,
  SourcedItem,
  SourcedMessage,
} from './types.mts';

import { FeedbackPublishedBadges } from '../../../../config/pull-requests/feedback/rating.mts';
import { Lazy } from '../../../base/lazy.mts';
import { LedgerAvailability } from '../ledger/enums.mts';

import { AwaitingReplies } from './awaiting-replies.mts';
import {
  BadgeLeadingEmphasisPattern,
  FeedbackOrigin,
  FeedbackThreadSubject,
  ReviewPlacementKind,
} from './constants.mts';
import { FeedbackMessages } from './feedback-messages.mts';
import {
  FeedbackItemKind,
  FeedbackReviewState,
  FeedbackSkipReason,
  FeedbackUnattributedReason,
} from './inventory.mts';
import { ReviewRows } from './review-rows.mts';
import { UnansweredItems } from './unanswered-items.mts';

/**
 * Collects a pull request's review feedback into its items, the items skipped as noise,
 * acknowledgments or dismissed reviews, the viewer's own notes, and the pending comments that
 * cannot be attributed as notes.
 *
 * An unclaimed pending comment is a note only where the ledger is present. Otherwise it is
 * unattributed, because a missing claim proves nothing about a ledger that is absent, quarantined,
 * newer or unreadable.
 *
 * A viewer reply at pull request level that is not noise answers the items of the authors it
 * mentions with `@`, or where it mentions nobody, the items of the author of the nearest earlier
 * item that is neither noise nor an acknowledgment. A noise message, a bare command comment such as
 * `/reviewing` included, takes no reply and never counts as a response.
 *
 * The ids of a review-body item and a conversation-comment item carry a `review:` or `comment:`
 * prefix, because a review's id and an issue comment's id come from separate GitHub id sequences
 * and a bare number can collide. A review row's id follows its review's with the row's own, as in
 * `review:<review id>:<row id>`. Where GitHub reports no numeric id, the id falls back to the
 * GraphQL node id, the only identity GitHub's schema guarantees to exist, as in `review:<nodeId>`.
 *
 * Three facts about GitHub shape what the inventory reads:
 *
 * 1. GitHub shows a pending comment only to its author.
 * 2. A review with an empty body is a container GitHub makes for inline comments or a thread reply.
 * 3. A review thread can be outdated and still open.
 */
export class FeedbackInventory implements IFeedbackInventory {
  readonly #input: PullRequestFeedbackInput;
  readonly #messages = new Lazy((): FeedbackMessages => FeedbackMessages.of(this.#input));
  readonly #commentMessages = new Lazy((): readonly SourcedMessage[] =>
    this.#input.comments.map(comment => this.#messages.value.commentMessageOf(comment)),
  );
  readonly #rows = new Lazy(
    (): ReviewRows =>
      ReviewRows.of({
        author: this.#input.author,
        messages: this.#messages.value,
        reviews: this.#messages.value.bodiedReviews,
        viewer: this.#input.viewer,
      }),
  );
  readonly #answeredRowIds = new Lazy(
    (): ReadonlySet<string> =>
      new Set(
        this.#messages.value.standingReviews.flatMap(review =>
          this.#rows.value
            .rowsOf(review)
            .flatMap(placed =>
              this.#commentMessages.value.some(reply =>
                this.#rows.value.isAnsweredBy(placed, reply),
              )
                ? [placed.itemId]
                : [],
            ),
        ),
      ),
  );
  readonly #attributions = new Lazy((): readonly PendingAttribution[] =>
    this.#isAuthor
      ? this.#input.pendingComments.flatMap(comment =>
          this.#isClaimed(comment)
            ? []
            : [{ comment, reason: this.#unattributedReasonOf(comment) }],
        )
      : [],
  );
  readonly #awaitingReply = new Lazy(
    (): readonly InventoryItem[] =>
      AwaitingReplies.of({
        input: this.#input,
        messages: this.#messages.value,
        rows: this.#rows.value,
        threadItems: this.items,
      }).items,
  );
  readonly #dismissed = new Lazy((): readonly SkippedFeedbackItem[] =>
    this.#input.reviews.flatMap(review => this.#dismissedOf(review)),
  );
  readonly #sourced = new Lazy((): readonly SourcedItem[] => [
    ...this.#input.threads.flatMap(thread => {
      const first = thread.comments.at(0);
      return first === undefined ? [] : [this.#threadItemOf(thread, first)];
    }),
    ...this.#messages.value.bodiedReviews.flatMap(review => this.#reviewItemsOf(review)),
    ...this.#input.comments.flatMap(comment =>
      comment.author === this.#input.viewer
        ? []
        : [
            {
              ...this.#pullRequestItemOf(this.#messages.value.commentMessageOf(comment)),
              id: this.#messages.value.commentItemIdOf(comment),
              kind: FeedbackItemKind.ConversationComment,
            },
          ],
    ),
  ]);
  readonly #filtered = new Lazy((): readonly FilteredItem[] =>
    this.#sourced.value.map(item => ({
      item,
      kept: item.messages.filter(message => FeedbackMessages.isKept(message)),
    })),
  );
  readonly #items = new Lazy((): readonly CollectedItem[] =>
    this.#filtered.value
      .toSorted(
        (first, second) =>
          FeedbackInventory.#firstInstantOf(first.item) -
          FeedbackInventory.#firstInstantOf(second.item),
      )
      .flatMap(({ item, kept }): readonly CollectedItem[] => {
        const first = kept.at(0);
        return first === undefined
          ? []
          : [
              {
                ...item,
                body: first.body,
                hasNumericIds: item.messages.every(({ numericId }) => numericId !== null),
                messages: kept.map(({ at, author, isOurs }) => ({ at, author, isOurs })),
              },
            ];
      }),
  );
  readonly #notes = new Lazy((): readonly FeedbackNote[] =>
    this.#attributions.value.flatMap(({ comment, reason }) =>
      reason === null ? [FeedbackInventory.#noteOf(comment)] : [],
    ),
  );
  readonly #ownPendingComments = new Lazy((): readonly FeedbackNote[] =>
    this.#isAuthor
      ? this.#input.pendingComments.map(comment => FeedbackInventory.#noteOf(comment))
      : [],
  );
  readonly #pullRequestMessages = new Lazy((): readonly SourcedMessage[] =>
    [
      ...this.#messages.value.standingReviews.map(review =>
        this.#messages.value.reviewMessageOf(review),
      ),
      ...this.#commentMessages.value,
    ]
      .filter(message => !message.isOurs && !message.isNoise)
      .toSorted(
        (first, second) =>
          FeedbackMessages.instantOf(first.at) - FeedbackMessages.instantOf(second.at),
      ),
  );
  readonly #skipped = new Lazy((): readonly SkippedFeedbackItem[] => [
    ...this.#filtered.value.flatMap((filtered): readonly SkippedFeedbackItem[] =>
      FeedbackInventory.#isEmptied(filtered)
        ? [
            {
              id: filtered.item.id,
              kind: filtered.item.kind,
              reason: filtered.item.messages.every(({ isNoise }) => isNoise)
                ? FeedbackSkipReason.Noise
                : FeedbackSkipReason.Acknowledgment,
            },
          ]
        : [],
    ),
    ...this.#dismissed.value,
  ]);
  readonly #toolReviewNodeIds = new Lazy(
    (): ReadonlySet<string> =>
      new Set(
        this.#input.pendingComments.flatMap(comment =>
          this.#isClaimed(comment) || FeedbackInventory.#isBadgeShaped(comment.body)
            ? [comment.reviewNodeId]
            : [],
        ),
      ),
  );
  readonly #unanswered = new Lazy(
    (): UnansweredItems => UnansweredItems.of(this.items.filter(({ isResolved }) => !isResolved)),
  );
  readonly #unattributed = new Lazy((): readonly FeedbackUnattributed[] =>
    this.#attributions.value.flatMap(({ comment, reason }) =>
      reason === null
        ? []
        : [{ ...FeedbackInventory.#noteOf(comment), reason, reviewNodeId: comment.reviewNodeId }],
    ),
  );
  readonly #unrepliedOwn = new Lazy((): readonly CollectedItem[] =>
    this.items
      .filter(item => item.kind === FeedbackItemKind.Thread)
      .filter(
        ({ isResolved, messages }) =>
          !isResolved && messages.length === 1 && messages.every(({ isOurs }) => isOurs),
      ),
  );
  readonly #viewerReplies = new Lazy((): readonly SourcedMessage[] =>
    [
      ...this.#input.comments.flatMap(comment =>
        comment.author === this.#input.viewer
          ? [this.#messages.value.commentMessageOf(comment)]
          : [],
      ),
      ...this.#messages.value.standingReviews.flatMap(review =>
        review.author === this.#input.viewer ? [this.#messages.value.reviewMessageOf(review)] : [],
      ),
    ]
      .filter(message => !message.isNoise)
      .toSorted(
        (first, second) =>
          FeedbackMessages.instantOf(first.at) - FeedbackMessages.instantOf(second.at),
      ),
  );

  private constructor(input: PullRequestFeedbackInput) {
    this.#input = input;
  }

  public get answeredRowIds(): ReadonlySet<string> {
    return this.#answeredRowIds.value;
  }

  public get awaitingReply(): readonly InventoryItem[] {
    return this.#awaitingReply.value;
  }

  public get items(): readonly CollectedItem[] {
    return this.#items.value;
  }

  public get notes(): readonly FeedbackNote[] {
    return this.#notes.value;
  }

  public get ownPendingComments(): readonly FeedbackNote[] {
    return this.#ownPendingComments.value;
  }

  public get skipped(): readonly SkippedFeedbackItem[] {
    return this.#skipped.value;
  }

  public get unanswered(): UnansweredItems {
    return this.#unanswered.value;
  }

  public get unattributed(): readonly FeedbackUnattributed[] {
    return this.#unattributed.value;
  }

  public get unrepliedOwn(): readonly CollectedItem[] {
    return this.#unrepliedOwn.value;
  }

  get #isAuthor(): boolean {
    return this.#input.viewer === this.#input.author;
  }

  static #anchorOf({
    line,
    path,
  }: Pick<FeedbackThreadInput, 'line' | 'path'>): FeedbackAnchor | null {
    return path === null ? null : { line, path };
  }

  static #firstInstantOf({ messages }: Pick<SourcedItem, 'messages'>): number {
    return FeedbackMessages.instantOf(messages[0].at);
  }

  static #isBadgeShaped(body: string): boolean {
    const opening = body.trim().replace(BadgeLeadingEmphasisPattern, '');
    return FeedbackPublishedBadges.some(badge => opening.startsWith(badge));
  }

  static #isEmptied({ kept }: FilteredItem): boolean {
    return kept.length === 0;
  }

  static #noteOf({ body, id, line, nodeId, path }: FeedbackPendingCommentInput): FeedbackNote {
    return {
      anchor: FeedbackInventory.#anchorOf({ line, path }),
      body,
      id,
      nodeId,
    };
  }

  static #threadAnchorOf({
    line,
    path,
    subjectType,
  }: Pick<FeedbackThreadInput, 'line' | 'path' | 'subjectType'>): FeedbackAnchor | null {
    switch (subjectType) {
      case FeedbackThreadSubject.File:
        return FeedbackInventory.#anchorOf({ line: null, path });
      case FeedbackThreadSubject.Line:
        return FeedbackInventory.#anchorOf({ line, path });
    }
  }

  #dismissedOf(review: FeedbackReviewInput): readonly SkippedFeedbackItem[] {
    switch (review.state) {
      case FeedbackReviewState.Approved:
      case FeedbackReviewState.ChangesRequested:
      case FeedbackReviewState.Commented:
        return [];
      case FeedbackReviewState.Dismissed: {
        if (review.body.trim() === '' || review.author === this.#input.viewer) {
          return [];
        }
        const rows = this.#rows.value.rowsOf(review);
        return rows.length === 0
          ? [
              {
                id: this.#messages.value.reviewItemIdOf(review),
                kind: FeedbackItemKind.ReviewBody,
                reason: FeedbackSkipReason.Dismissed,
              },
            ]
          : rows.map(({ itemId }) => ({
              id: itemId,
              kind: FeedbackItemKind.ReviewRow,
              reason: FeedbackSkipReason.Dismissed,
            }));
      }
    }
  }

  #isClaimed({ id }: FeedbackPendingCommentInput): boolean {
    return id !== null && this.#input.claimedCommentIds.has(id);
  }

  #pullRequestItemOf(message: SourcedMessage): Omit<SourcedItem, 'id' | 'kind'> {
    return {
      anchor: null,
      isAddressedToUs: this.#isAuthor,
      isOutdated: false,
      isResolved: false,
      messages: message.isNoise
        ? [message]
        : [
            message,
            ...this.#viewerReplies.value.filter(
              reply =>
                FeedbackMessages.instantOf(reply.at) > FeedbackMessages.instantOf(message.at) &&
                FeedbackMessages.isReplyTo(reply, {
                  author: message.author,
                  earlier: this.#pullRequestMessages.value,
                }),
            ),
          ],
      origin: FeedbackOrigin.PeerReview,
      replyCommentId: null,
    };
  }

  #reviewItemsOf(review: FeedbackReviewInput): readonly SourcedItem[] {
    const placement = this.#rows.value.placementOf(review);
    switch (placement.kind) {
      case ReviewPlacementKind.Body:
        return [
          {
            ...this.#pullRequestItemOf(this.#messages.value.reviewMessageOf(review)),
            id: this.#messages.value.reviewItemIdOf(review),
            kind: FeedbackItemKind.ReviewBody,
          },
        ];
      case ReviewPlacementKind.None:
        return [];
      case ReviewPlacementKind.Rows: {
        const message = this.#messages.value.reviewMessageOf(review);
        return placement.rows.map(placed =>
          this.#rowItemOf(placed, { message, origin: placement.origin }),
        );
      }
    }
  }

  #rowItemOf(placed: PlacedReviewRow, { message, origin }: ReviewRowItemOptions): SourcedItem {
    const opening = { ...message, body: placed.row.text };
    return {
      anchor: { line: placed.row.line, path: placed.row.path },
      id: placed.itemId,
      isAddressedToUs: this.#isAuthor,
      isOutdated: false,
      isResolved: false,
      kind: FeedbackItemKind.ReviewRow,
      messages: message.isNoise
        ? [opening]
        : [
            opening,
            ...this.#commentMessages.value.filter(reply =>
              this.#rows.value.isNamedBy(placed, reply),
            ),
          ],
      origin,
      replyCommentId: null,
    };
  }

  #threadItemOf(
    { comments, id, isOutdated, isResolved, ...placement }: FeedbackThreadInput,
    first: FeedbackCommentInput,
  ): SourcedItem {
    const messages: SourcedItem['messages'] = [
      this.#messages.value.commentMessageOf(first),
      ...comments.slice(1).map(comment => this.#messages.value.commentMessageOf(comment)),
    ];
    return {
      anchor: FeedbackInventory.#threadAnchorOf(placement),
      id,
      isAddressedToUs: this.#isAuthor || messages.some(({ isOurs }) => isOurs),
      isOutdated,
      isResolved,
      kind: FeedbackItemKind.Thread,
      messages,
      origin:
        this.#isAuthor && messages[0].isOurs
          ? FeedbackOrigin.SelfReview
          : FeedbackOrigin.PeerReview,
      replyCommentId: first.id,
    };
  }

  #unattributedReasonOf({
    body,
    reviewNodeId,
  }: FeedbackPendingCommentInput): FeedbackUnattributedReason | null {
    switch (this.#input.ledgerAvailability) {
      case LedgerAvailability.Absent:
      case LedgerAvailability.Newer:
      case LedgerAvailability.Quarantined:
      case LedgerAvailability.Unreadable:
        return FeedbackUnattributedReason.LedgerUnavailable;
      case LedgerAvailability.Present:
        if (FeedbackInventory.#isBadgeShaped(body)) {
          return FeedbackUnattributedReason.BadgeShaped;
        }
        if (this.#toolReviewNodeIds.value.has(reviewNodeId)) {
          return FeedbackUnattributedReason.ToolReview;
        }
        return null;
    }
  }

  public static of(input: PullRequestFeedbackInput): FeedbackInventory {
    return new FeedbackInventory(input);
  }

  public static read<Failure extends Error>({
    claimedCommentIds = new Set<number>(),
    coordinates,
    ledgerAvailability = LedgerAvailability.Absent,
    source,
  }: FeedbackInventoryReadOptions<Failure>): Result<FeedbackInventoryReading, Failure> {
    const threads = source.getReviewThreads(coordinates);
    if (threads.data === undefined) {
      return { error: threads.error };
    }
    const feedback = source.getPullRequestFeedback(coordinates);
    if (feedback.data === undefined) {
      return { error: feedback.error };
    }
    return {
      data: {
        author: feedback.data.author,
        inventory: FeedbackInventory.of({
          ...feedback.data,
          claimedCommentIds,
          ledgerAvailability,
          threads: threads.data,
        }),
        viewer: feedback.data.viewer,
      },
    };
  }
}
