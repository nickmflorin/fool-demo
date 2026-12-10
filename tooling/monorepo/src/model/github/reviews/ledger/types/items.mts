import type { GithubComment, PlacedGithubComment } from './github.mts';
import type {
  Anchor,
  ClosedItem,
  ClosedStatus,
  HistoryEvent,
  ItemKey,
  PendingItem,
  PendingOrigin,
  PostedLocation,
  ReviewLedgerRecord,
  Round,
  RoundId,
  Sha,
  Timestamp,
} from './record.mts';
import type { FeedbackPlacement } from '../../feedback/constants.mts';
import type {
  ClosedState,
  DiffSide,
  DropReason,
  GithubReviewState,
  PendingState,
  PublicationRoute,
  ReviewEvent,
  UnnamedDropReason,
} from '../enums.mts';

/**
 * Defines an item to add to a round, with its body and where it came from.
 */
export interface NewLedgerItem {
  readonly anchor: Anchor | null;
  readonly body: string;
  readonly source: PendingOrigin;
}

/**
 * Defines the head a re-anchoring moves each scored item's anchor to.
 */
export interface ReAnchoredOptions {
  readonly headSha: Sha;
}

/**
 * Defines the fields of a {@link Round} that the caller settles when the round starts.
 */
export type RoundStart = Pick<
  Round,
  | 'filePatchIds'
  | 'mergeBaseSha'
  | 'mode'
  | 'permission'
  | 'post'
  | 'prPatchId'
  | 'reviewedHeadSha'
  | 'selection'
>;

/**
 * Defines the GitHub comment that a ledger item became in a pending review.
 */
export interface PendingComment {
  readonly githubCommentId: number;
  readonly item: ItemKey;
}

/**
 * Defines the items that joined a pending review on GitHub, with the comments they became.
 */
export interface PendingJoin {
  readonly comments: readonly PendingComment[];
  readonly githubReviewId: number;
}

/**
 * Defines a pending review rebuilt on GitHub and the items returned to drafts to be posted again.
 */
export interface PendingRebuild {
  readonly githubReviewId: number;
  readonly items: readonly ItemKey[];
}

/**
 * Defines an item a publication posted and where it landed on GitHub.
 */
export interface PostedItem {
  readonly item: ItemKey;
  readonly location: null | PostedLocation;
}

/**
 * Defines a comment, on a line or on a whole file, as a review sent it to GitHub.
 */
export type SentReviewComment =
  | {
      readonly body: string;
      readonly line: number;
      readonly path: string;
      readonly side: DiffSide;
      readonly subject: typeof FeedbackPlacement.Line;
    }
  | {
      readonly body: string;
      readonly line?: never;
      readonly path: string;
      readonly side?: never;
      readonly subject: typeof FeedbackPlacement.File;
    };

/**
 * Defines a comment a review on GitHub holds, as a read of the review's state reports it.
 */
export interface ReviewedComment {
  /**
   * The comment's place in the diff, or null where GitHub reads none back, as it does for every
   * file-level comment.
   */
  readonly anchor: null | Pick<Anchor, 'line' | 'path' | 'side'>;
  readonly body: string;
  readonly id: number;
  readonly placement: null | Pick<PostedLocation, 'threadId'>;
}

/**
 * Defines what finds one posted item's comment among a review's comments on GitHub, where the
 * comment id the ledger holds wins over the comment the review sent.
 */
export interface CommentPlacementLookup {
  /**
   * The id of the item's comment that the ledger holds, or undefined where it holds none.
   */
  readonly githubCommentId: number | undefined;
  /**
   * The comment the review sent for the item, or undefined where it sent none.
   */
  readonly sent: SentReviewComment | undefined;
}

/**
 * Defines the posted items to place among a review's comments on GitHub, with what the review sent
 * for each.
 */
export interface ItemPlacement {
  readonly comments: readonly ReviewedComment[];
  readonly items: readonly ItemKey[];
  readonly sent: ReadonlyMap<ItemKey, SentReviewComment>;
}

/**
 * Defines how a set of items was published to GitHub, as a submitted review or as replies.
 */
export type Publication =
  | {
      readonly event: ReviewEvent;
      readonly githubReviewId: number;
      readonly items: readonly PostedItem[];
      readonly route: typeof PublicationRoute.Review;
    }
  | {
      readonly event?: never;
      readonly githubReviewId: number;
      readonly items: readonly PostedItem[];
      readonly route: typeof PublicationRoute.Reply;
    };

/**
 * Defines a review submitted on a round with an event and none of the round's items.
 */
export interface ItemlessSubmission {
  readonly event: ReviewEvent;
  readonly githubReviewId: number;
}

export type DropRequest =
  | [reason: Exclude<UnnamedDropReason, typeof UnnamedDropReason.DeletedOnGithub>]
  | [reason: typeof DropReason.Overruled, overruledBy: string];

/**
 * Defines the later round that supersedes a round and takes its pending items.
 */
export interface Supersession {
  readonly by: RoundId;
}

/**
 * Defines a ledger record with the item bodies written and removed since it was last saved.
 */
export interface LedgerChangesData {
  readonly bodies: ReadonlyMap<ItemKey, string>;
  readonly record: ReviewLedgerRecord;
  readonly removedBodies: ReadonlySet<ItemKey>;
}

/**
 * Defines the fields every history event carries, whatever its kind.
 */
export interface HistoryEventBase {
  readonly at: Timestamp;
  readonly headSha: Sha;
  readonly session: string;
}

/**
 * Defines a closed item that was posted to GitHub.
 */
export type PostedStub = Extract<ClosedItem, { readonly closedAs: typeof ClosedState.Posted }>;

/**
 * Narrows a {@link PendingItem} to the members in one pending state.
 *
 * @template State The pending state the item is in.
 */
export type PendingItemIn<State extends PendingState> = Extract<
  PendingItem,
  { readonly state: State }
>;

/**
 * Defines a history event and the round it belongs to.
 */
export interface RoundEvent {
  readonly event: HistoryEvent;
  readonly round: RoundId;
}

/**
 * Defines when and how a pending item closes.
 */
export interface ItemClosing {
  readonly at: Timestamp;
  readonly status: ClosedStatus;
}

/**
 * Defines values to key as new items of one round.
 *
 * @template Value The value each new key is paired with.
 */
export interface ItemKeying<Value> {
  readonly round: RoundId;
  readonly values: readonly Value[];
}

/**
 * Defines the comments on a GitHub review that the ledger lacks, keyed as items of one round.
 */
export type HumanItems =
  | {
      readonly at: Timestamp;
      readonly githubReviewId: number;
      readonly keyed: readonly (readonly [ItemKey, PlacedGithubComment])[];
      readonly round: RoundId;
      readonly state: typeof GithubReviewState.Submitted;
    }
  | {
      readonly at?: never;
      readonly githubReviewId?: never;
      readonly keyed: readonly (readonly [ItemKey, GithubComment])[];
      readonly round: RoundId;
      readonly state: typeof GithubReviewState.Pending;
    };

/**
 * Defines a comment on GitHub that the ledger lacks, keyed as an item of one round.
 */
export interface HumanComment {
  readonly comment: GithubComment;
  readonly key: ItemKey;
  readonly round: RoundId;
}

/**
 * Defines a comment of a submitted GitHub review that the ledger lacks, keyed as an item of one
 * round, with the review that holds it and the moment it is recorded as posted.
 */
export interface HumanStub extends HumanComment {
  readonly at: Timestamp;
  readonly comment: PlacedGithubComment;
  readonly githubReviewId: number;
}
