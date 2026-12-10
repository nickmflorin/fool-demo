import type { CollectedItem, InventoryItem } from './inventory.mts';
import type {
  AwaitedItemOptions,
  AwaitingRepliesData,
  FeedbackReviewInput,
  FeedbackThreadInput,
  PlacedReviewRow,
  ReviewRowItemOptions,
  SourcedMessage,
} from './types.mts';

import { Lazy } from '../../../base/lazy.mts';

import { FeedbackOrigin, FeedbackReplyRole, ReviewPlacementKind } from './constants.mts';
import { FeedbackMessages } from './feedback-messages.mts';
import { FeedbackItemKind } from './inventory.mts';
import { UnansweredItems } from './unanswered-items.mts';

/**
 * Resolves which of a pull request's feedback items still await a reply.
 */
export class AwaitingReplies {
  readonly #data: AwaitingRepliesData;
  readonly #conversation = new Lazy(
    (): Partial<Record<FeedbackReplyRole, SourcedMessage[]>> =>
      Object.groupBy(
        [
          ...this.#data.messages.standingReviews.map(review =>
            this.#data.messages.reviewMessageOf(review),
          ),
          ...this.#data.input.comments.map(comment =>
            this.#data.messages.commentMessageOf(comment),
          ),
        ]
          .filter(message => FeedbackMessages.isKept(message))
          .toSorted(
            (first, second) =>
              FeedbackMessages.instantOf(first.at) - FeedbackMessages.instantOf(second.at),
          ),
        message =>
          this.#data.messages.isResponse(message)
            ? FeedbackReplyRole.Response
            : FeedbackReplyRole.Awaitable,
      ),
  );
  readonly #pullRequestFeedback = new Lazy((): readonly InventoryItem[] => [
    ...this.#data.messages.bodiedReviews.flatMap(review => this.#reviewItemsOf(review)),
    ...this.#data.input.comments.flatMap(comment => {
      if (comment.author === this.#data.input.viewer) {
        return [];
      }
      const message = this.#data.messages.commentMessageOf(comment);
      return this.#awaitedItemOf(message, {
        id: this.#data.messages.commentItemIdOf(comment),
        kind: FeedbackItemKind.ConversationComment,
        origin: FeedbackOrigin.PeerReview,
        replies: this.#repliesTo(message),
      });
    }),
  ]);
  readonly #items = new Lazy((): readonly InventoryItem[] => [
    ...this.#data.threadItems.filter(item => this.#isThreadAwaitingReply(item)),
    ...this.#pullRequestFeedback.value.filter(item => this.#isAwaitingReply(item)),
  ]);
  readonly #keptComments = new Lazy((): readonly SourcedMessage[] =>
    this.#data.input.comments.flatMap(comment => {
      const message = this.#data.messages.commentMessageOf(comment);
      return FeedbackMessages.isKept(message) ? [message] : [];
    }),
  );
  readonly #reviewerResolvedThreadIds = new Lazy(
    (): Set<string> =>
      new Set(
        this.#data.input.threads.flatMap(thread =>
          this.#isResolvedByReviewer(thread) ? [thread.id] : [],
        ),
      ),
  );

  private constructor(data: AwaitingRepliesData) {
    this.#data = data;
  }

  public get items(): readonly InventoryItem[] {
    return this.#items.value;
  }

  #awaitedItemOf(
    message: SourcedMessage,
    { id, kind, origin, replies }: AwaitedItemOptions,
  ): readonly InventoryItem[] {
    return FeedbackMessages.isKept(message)
      ? [
          {
            id,
            isAddressedToUs: this.#data.input.viewer === this.#data.input.author,
            isResolved: false,
            kind,
            messages: [message, ...replies],
            origin,
          },
        ]
      : [];
  }

  #isAwaitingReply({ messages, origin }: InventoryItem): boolean {
    return messages
      .slice(-1)
      .some(
        latest =>
          !this.#data.messages.isResponse(latest) ||
          UnansweredItems.isUnansweredOpening({ messages, origin }),
      );
  }

  /**
   * Decides whether the reviewer who opened a thread resolved it.
   *
   * A reviewer resolves their own thread to say its point is answered, and the author never
   * resolves a reviewer's thread, so that resolution settles the thread whatever its last message
   * says.
   */
  #isResolvedByReviewer({ comments, resolvedBy }: FeedbackThreadInput): boolean {
    return comments
      .slice(0, 1)
      .some(
        opener =>
          opener.author === resolvedBy &&
          !this.#data.messages.isResponse(this.#data.messages.commentMessageOf(opener)),
      );
  }

  #isThreadAwaitingReply(item: CollectedItem): boolean {
    switch (item.kind) {
      case FeedbackItemKind.ConversationComment:
      case FeedbackItemKind.ReviewBody:
      case FeedbackItemKind.ReviewRow:
        return false;
      case FeedbackItemKind.Thread:
        return !this.#reviewerResolvedThreadIds.value.has(item.id) && this.#isAwaitingReply(item);
    }
  }

  #repliesTo(message: SourcedMessage): readonly SourcedMessage[] {
    const { awaitable = [], response = [] } = this.#conversation.value;
    return response.filter(
      reply =>
        FeedbackMessages.instantOf(reply.at) > FeedbackMessages.instantOf(message.at) &&
        FeedbackMessages.isReplyTo(reply, { author: message.author, earlier: awaitable }),
    );
  }

  #reviewItemsOf(review: FeedbackReviewInput): readonly InventoryItem[] {
    const placement = this.#data.rows.placementOf(review);
    switch (placement.kind) {
      case ReviewPlacementKind.Body: {
        const message = this.#data.messages.reviewMessageOf(review);
        return this.#awaitedItemOf(message, {
          id: this.#data.messages.reviewItemIdOf(review),
          kind: FeedbackItemKind.ReviewBody,
          origin: FeedbackOrigin.PeerReview,
          replies: this.#repliesTo(message),
        });
      }
      case ReviewPlacementKind.None:
        return [];
      case ReviewPlacementKind.Rows:
        return this.#rowItemsOf(placement.rows, {
          message: this.#data.messages.reviewMessageOf(review),
          origin: placement.origin,
        });
    }
  }

  #rowItemsOf(
    rows: readonly PlacedReviewRow[],
    { message, origin }: ReviewRowItemOptions,
  ): readonly InventoryItem[] {
    return rows.flatMap(placed =>
      this.#awaitedItemOf(message, {
        id: placed.itemId,
        kind: FeedbackItemKind.ReviewRow,
        origin,
        replies: this.#keptComments.value.filter(reply => this.#data.rows.isNamedBy(placed, reply)),
      }),
    );
  }

  public static of(data: AwaitingRepliesData): AwaitingReplies {
    return new AwaitingReplies(data);
  }
}
