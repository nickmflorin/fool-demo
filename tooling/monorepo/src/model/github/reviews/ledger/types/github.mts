import type { GithubReviewState, ReviewEvent } from '../enums.mts';
import type { Anchor, Hash, ReplyState, Sha, Timestamp } from './record.mts';

/**
 * Describes a review comment on a pull request as GitHub reports it.
 */
export interface GithubComment {
  readonly anchor: Anchor | null;
  readonly body: string;
  readonly id: number;
  /**
   * The mark of a reply in a thread, as opposed to a comment that opens one.
   *
   * GitHub posts a reply as a review of its own, so the review that carries a comment cannot tell
   * a reply from a review comment.
   */
  readonly isReply: boolean;
  readonly replyState: ReplyState;
  /**
   * The id of the review thread GitHub reports the comment in, or null where GitHub reported it in
   * no thread.
   */
  readonly threadId: null | string;
}

/**
 * Describes a review comment that GitHub reports inside a review thread.
 */
export type PlacedGithubComment = GithubComment & { readonly threadId: string };

/**
 * Defines a review on a pull request as GitHub reports it, either pending or submitted.
 *
 * GitHub allows one pending review per user on a pull request, and only a submitted review carries
 * an event.
 */
export type GithubReview =
  | {
      readonly comments: readonly GithubComment[];
      readonly event: ReviewEvent;
      readonly id: number;
      readonly state: typeof GithubReviewState.Submitted;
    }
  | {
      readonly comments: readonly GithubComment[];
      readonly event?: never;
      readonly id: number;
      readonly state: typeof GithubReviewState.Pending;
    };

/**
 * Defines what GitHub reports about a pull request that a ledger is reconciled against.
 */
export interface GithubSnapshot {
  readonly headSha: Sha;
  /**
   * Whether the reader listed every comment of every review, pending or submitted, on every page
   * and by every author.
   *
   * A comment missing from a review is read as deleted only under this mark, because a read that
   * stops before the last page omits comments that still exist.
   */
  readonly isComplete: boolean;
  /**
   * The patch id of the pull request's head, or null where the head was not available locally and
   * so cannot be compared.
   */
  readonly patchId: Hash | null;
  readonly reviews: readonly GithubReview[];
  readonly updatedAt: Timestamp;
}
