import type { FeedbackOrigin } from './constants.mts';

/**
 * Defines the kinds of review feedback item a pull request carries.
 */
export const FeedbackItemKind = Object.freeze({
  ConversationComment: 'conversation-comment',
  ReviewBody: 'review-body',
  ReviewRow: 'review-row',
  Thread: 'thread',
} as const);

export type FeedbackItemKind = (typeof FeedbackItemKind)[keyof typeof FeedbackItemKind];

/**
 * Defines the states a pull request review takes, spelled as GitHub spells them.
 */
export const FeedbackReviewState = Object.freeze({
  Approved: 'APPROVED',
  ChangesRequested: 'CHANGES_REQUESTED',
  Commented: 'COMMENTED',
  Dismissed: 'DISMISSED',
  Pending: 'PENDING',
} as const);

export type FeedbackReviewState = (typeof FeedbackReviewState)[keyof typeof FeedbackReviewState];

/**
 * Defines the states GitHub reports for a submitted review.
 *
 * The pending state is left out because GitHub lists a pending review only to its author.
 */
export const SubmittedFeedbackReviewStates = [
  FeedbackReviewState.Approved,
  FeedbackReviewState.ChangesRequested,
  FeedbackReviewState.Commented,
  FeedbackReviewState.Dismissed,
] as const satisfies readonly FeedbackReviewState[];

/**
 * Defines a state in {@link SubmittedFeedbackReviewStates}.
 */
export type SubmittedFeedbackReviewState = (typeof SubmittedFeedbackReviewStates)[number];

/**
 * Defines the reasons a feedback item is left out of the collected items.
 */
export const FeedbackSkipReason = Object.freeze({
  Acknowledgment: 'acknowledgment',
  Dismissed: 'dismissed',
  Noise: 'noise',
} as const);

export type FeedbackSkipReason = (typeof FeedbackSkipReason)[keyof typeof FeedbackSkipReason];

/**
 * Defines the reasons an unclaimed pending comment is reported as unattributed rather than as a
 * note.
 */
export const FeedbackUnattributedReason = Object.freeze({
  BadgeShaped: 'badge-shaped',
  /**
   * The ledger could not vouch for the comment, because a missing claim proves nothing where the
   * ledger is absent, quarantined, newer or unreadable.
   */
  LedgerUnavailable: 'ledger-unavailable',
  ToolReview: 'tool-review',
} as const);

export type FeedbackUnattributedReason =
  (typeof FeedbackUnattributedReason)[keyof typeof FeedbackUnattributedReason];

/**
 * Defines one message in a review feedback item.
 */
export interface FeedbackMessage {
  readonly at: string;
  readonly author: string;
  /**
   * Whether the signed-in viewer wrote the message.
   */
  readonly isOurs: boolean;
}

/**
 * Defines one review feedback item on a pull request, with its messages.
 */
export interface InventoryItem {
  readonly id: string;
  readonly isAddressedToUs: boolean;
  readonly isResolved: boolean;
  readonly kind: FeedbackItemKind;
  /**
   * The item's messages, oldest first.
   */
  readonly messages: readonly FeedbackMessage[];
  readonly origin: FeedbackOrigin;
}

/**
 * Defines the file, and the line where there is one, that a feedback item is anchored to.
 */
export interface FeedbackAnchor {
  readonly line: null | number;
  readonly path: string;
}

/**
 * Defines a feedback item as the collector reports it.
 */
export interface CollectedItem extends InventoryItem {
  readonly anchor: FeedbackAnchor | null;
  /**
   * The body of the item's first message.
   */
  readonly body: string;
  /**
   * Whether every message the item is built from has a numeric id.
   *
   * A REST reply to a review comment needs the numeric id of the thread's opening comment, so an
   * item with a message lacking one cannot be replied to that way.
   */
  readonly hasNumericIds: boolean;
  readonly isOutdated: boolean;
  /**
   * The numeric id of the thread's opening comment, which GitHub's REST route takes as the comment
   * a reply answers, or null where the item has no such id.
   */
  readonly replyCommentId: null | number;
}
