import type { Result } from '@tooling/lib/errors';

import type { EditPrecondition, UnrecordedWriteCause } from './constants.mts';
import type {
  DuplicateWriteError,
  MissingReviewBodyError,
  OutcomeUnknownError,
  ReviewBodyEditedSincePosted,
  ReviewNotViewersError,
  TargetEditedSincePosted,
  UnidentifiedWriteError,
  UnrecordedCommentDeletionError,
  UnrecordedOutcomeError,
  UnrecordedReviewDeletionError,
  UnrecordedReviewError,
  UnverifiableWriteError,
  WriteFailedError,
} from './errors.mts';
import type { RecordedWrite } from './recorded-write.mts';
import type { FormatOnlyClass } from '../../../../config/pull-requests/review-write-denials.mts';
import type {
  CommentBodyRead,
  GraphqlReadError,
  IReviewGitHubClient,
  NewReviewComment,
  PostedComment,
  PostedCommentError,
  PostedReview,
  PostReplyOptions,
  ReviewWriteRequest,
} from '../../client/index.mts';
import type { ReviewWriteCall } from '../../tool-calls/index.mts';
import type { FeedbackCommentInput } from '../feedback/index.mts';
import type {
  EditedCommentTarget,
  Hash,
  IllegalTransition,
  ItemKey,
  LedgerAvailability,
  LedgerBusy,
  LedgerKey,
  LedgerReadOnly,
  LedgerUnreadable,
  NewWriteEvent,
  PostedItem,
  ReviewEvent,
  ReviewLedger,
  ReviewLedgerDependencies,
  WriteState,
} from '../ledger/index.mts';

/**
 * Defines the GitHub reads and writes a {@link PostingRoute} makes.
 */
export type IPostingGitHub = Pick<
  IReviewGitHubClient,
  | 'createReview'
  | 'deleteIssueComment'
  | 'deletePendingReview'
  | 'deleteReviewComment'
  | 'editIssueComment'
  | 'editReview'
  | 'editReviewComment'
  | 'getIssueComment'
  | 'getPullRequestFeedback'
  | 'getReviewComment'
  | 'getReviewState'
  | 'postComment'
  | 'postReply'
  | 'submitReview'
>;

/**
 * Defines what a posting route is built over.
 */
export interface PostingRouteAtOptions {
  readonly client: IPostingGitHub;
  readonly cwd: string;
  readonly ledger: ReviewLedgerDependencies;
}

/**
 * Defines the review on GitHub that a {@link RecordedReview} and its {@link RecordedReviewBody}
 * address.
 */
export interface ReviewAddress {
  readonly owner: string;
  readonly pullRequest: number;
  readonly repo: string;
  readonly reviewId: number;
}

export interface PostingEditOptions {
  readonly body: string;
  readonly commentId: number;
  readonly owner: string;
  readonly pullRequest: number;
  readonly repo: string;
}

interface PostedWriteFields {
  readonly comment: PostedComment;
  readonly ledger: LedgerAvailability;
  readonly payloadHash: Hash;
  readonly precondition: EditPrecondition | null;
}

/**
 * Defines why a posted write went unrecorded, with the save's failure where the save failed.
 */
export type UnrecordedWriteReason =
  | { readonly cause: LedgerSaveError; readonly kind: typeof UnrecordedWriteCause.SaveFailed }
  | { readonly cause?: never; readonly kind: typeof UnrecordedWriteCause.LedgerReadOnly };

/**
 * Defines a write the posting route posted, recorded in the ledger or unrecorded with its reason.
 *
 * `ledger` is the availability the route read the ledger in, and `precondition` is how the route
 * checked an edit's target, or `null` for a reply or a comment.
 *
 * A write GitHub accepted is a posted write even where its record failed, because GitHub would
 * carry a retried post twice.
 */
export type PostedWrite =
  | (PostedWriteFields & { readonly reason: UnrecordedWriteReason; readonly recorded: false })
  | (PostedWriteFields & { readonly reason?: never; readonly recorded: true });

/**
 * Defines the ledger availability and the edit precondition a write is posted under.
 */
export type PostingOutcome = Pick<PostedWriteFields, 'ledger' | 'precondition'>;

/**
 * Defines the failure {@link ReviewLedger.recordWriteAndSave} returns.
 */
export type LedgerSaveError = NonNullable<ReturnType<ReviewLedger['recordWriteAndSave']>['error']>;

/**
 * Defines the failure reading an edit's target from GitHub returns.
 */
export type TargetReadError = NonNullable<ReturnType<IPostingGitHub['getReviewComment']>['error']>;

/**
 * Defines the comment an edit changes, with the read of its current body.
 */
export interface EditedComment {
  readonly read: () => ReturnType<IPostingGitHub['getReviewComment']>;
  readonly target: EditedCommentTarget;
}

/**
 * Defines the failures the posting route returns in place of a {@link PostedWrite}.
 */
export type PostingRouteError =
  | DuplicateWriteError
  | LedgerBusy
  | LedgerSaveError
  | OutcomeUnknownError
  | TargetEditedSincePosted
  | TargetReadError
  | UnidentifiedWriteError
  | UnrecordedOutcomeError
  | UnverifiableWriteError
  | WriteFailedError;

export type SendWrite = (postedBody: string) => Result<PostedComment, PostedCommentError>;

/**
 * Defines the reads that show whether a reply or a conversation comment is on GitHub.
 */
export interface LandedWrite {
  /**
   * The read of the viewer's comment carrying the posted body, sought for a reply only in the
   * answered comment's thread, which yields null where GitHub shows no such comment.
   */
  readonly commentOf: (postedBody: string) => Result<FeedbackCommentInput | null, TargetReadError>;
  /**
   * The read of a recorded comment, whose failure tells a comment GitHub no longer has apart from
   * every other failure.
   */
  readonly read: (commentId: number) => Result<CommentBodyRead, GraphqlReadError>;
}

export interface PlannedWrite {
  readonly body: string;
  readonly confirmedAbsent: boolean;
  readonly edited: EditedComment | null;
  readonly landed: LandedWrite | null;
  readonly pullRequest: number;
  readonly request: ReviewWriteRequest;
  readonly send: SendWrite;
  readonly writeClass: FormatOnlyClass;
}

export type WriteIdentity = Pick<NewWriteEvent, 'payloadHash' | 'target' | 'writeClass'>;

/**
 * Defines what the caller settles about an earlier post of the same write.
 */
export interface PostingRetryOptions {
  /**
   * The caller's confirmation that the write is absent from GitHub, which posts it again where the
   * ledger records an earlier post as posting or unknown, posts and records it where the ledger
   * names a quarantine and records nothing of it, and posts it unrecorded where the ledger is newer
   * or unreadable.
   *
   * For a reply or a conversation comment recorded as posting or unknown, the route records the
   * write as posted and refuses it where GitHub shows the viewer's own comment carrying its posted
   * body, in the answered comment's thread for a reply.
   */
  readonly confirmedAbsent: boolean;
}

/**
 * Defines one reply of a reply batch.
 */
export interface ReplyBatchEntry {
  readonly body: string;
  readonly commentId: number;
}

/**
 * Defines the reply a reply batch stopped at, with the failure the posting route returned for it.
 */
export interface FailedReplyBatchEntry {
  readonly entry: ReplyBatchEntry;
  readonly error: PostingRouteError;
}

/**
 * Defines the outcome of posting a reply batch, which stops at the first reply that is refused or
 * fails.
 */
export interface PostedReplyBatch {
  readonly failed: FailedReplyBatchEntry | null;
  readonly landed: readonly PostedWrite[];
}

/**
 * Defines a reply batch {@link PostingRoute.postReplies} posts on one pull request, in order.
 */
export interface PostRepliesOptions
  extends Omit<PostReplyOptions, 'body' | 'commentId'>, PostingRetryOptions {
  readonly entries: readonly [ReplyBatchEntry, ...ReplyBatchEntry[]];
}

export interface PostingAttempt {
  readonly confirmedAbsent: boolean;
  readonly edited: EditedComment | null;
  readonly isCommand: boolean;
  readonly landed: LandedWrite | null;
  readonly postedBody: string;
  readonly send: SendWrite;
  readonly write: RecordedWrite;
}

/**
 * Defines a failed or unknown write outcome, paired with the ledger state that records it.
 */
export type UnpostedOutcome =
  | { readonly error: OutcomeUnknownError; readonly state: typeof WriteState.Unknown }
  | { readonly error: WriteFailedError; readonly state: typeof WriteState.Failed };

/**
 * Defines a ledger item a review posts.
 */
export interface ReviewPostingItem {
  /**
   * The inline comment that carries the item, or null for an item that appears only in the review
   * body.
   */
  readonly comment: NewReviewComment | null;
  readonly key: ItemKey;
}

/**
 * Defines the pull request and the body every review request names.
 */
export interface ReviewRequestFields extends PostingRetryOptions {
  readonly body: string;
  readonly owner: string;
  readonly pullRequest: number;
  readonly repo: string;
}

/**
 * Defines a request to create a pending review on a pull request from ledger items.
 */
export interface PendingReviewRequest extends ReviewRequestFields {
  readonly commitId: string;
  readonly items: readonly ReviewPostingItem[];
  /**
   * The items already posting under an earlier payload hash, which the review posts beside the
   * items it moves.
   */
  readonly parkedItems: readonly ItemKey[];
}

/**
 * Defines a request to submit a review: one created with its inline comments in the same call, or
 * a pending review already on GitHub.
 *
 * A pending review on GitHub already holds its comments, so a request to submit one names its items
 * by key alone.
 */
export type SubmitReviewRequest =
  | (ReviewRequestFields & {
      readonly commitId: string;
      readonly event: ReviewEvent;
      readonly items: readonly ReviewPostingItem[];
      readonly parkedItems: readonly ItemKey[];
      readonly reviewId?: never;
    })
  | (ReviewRequestFields & {
      readonly commitId?: never;
      readonly event: ReviewEvent;
      readonly items: readonly ItemKey[];
      readonly parkedItems?: never;
      readonly reviewId: number;
    });

/**
 * Defines a review the posting route posted and recorded, with the items it posted.
 */
interface PostedReviewFields {
  readonly payloadHash: Hash;
  readonly postedItems: readonly ItemKey[];
  readonly review: PostedReview;
}

/**
 * Defines a review the posting route posted and recorded, carrying for a submitted review the
 * failure of the read that placed its items, or null where that read succeeded.
 *
 * GitHub's create-review response returns no comment ids, so the route places the review's items
 * by a second read, and a failure of that read must not fail a review GitHub already accepted.
 */
export type PostedReviewWrite =
  | (PostedReviewFields & {
      readonly event: null;
      readonly locationReadError?: never;
    })
  | (PostedReviewFields & {
      readonly event: ReviewEvent;
      readonly locationReadError: GraphqlReadError | null;
    });

/**
 * Defines the posted items a read of the review's state placed on GitHub, with the failure of that
 * read where it failed.
 */
export interface LocatedItems {
  readonly items: readonly PostedItem[];
  readonly readError: GraphqlReadError | null;
}

/**
 * Defines a pending review the posting route deleted, with the items it returned to drafts.
 */
export interface DeletedPendingReview {
  readonly returnedItems: readonly ItemKey[];
  readonly reviewId: number;
}

/**
 * Defines the pull request a comment is on, and the kind and id of the comment.
 */
export interface PullRequestCommentAddress {
  readonly owner: string;
  readonly pullRequest: number;
  readonly repo: string;
  readonly target: EditedCommentTarget;
}

/**
 * Defines the comment a recorded delete removed.
 */
export interface DeletedComment {
  readonly target: EditedCommentTarget;
}

/**
 * Defines the failures a comment delete returns in place of a {@link DeletedComment}.
 */
export type CommentDeletionError =
  | IllegalTransition
  | LedgerBusy
  | LedgerReadOnly
  | LedgerSaveError
  | LedgerUnreadable
  | PostedCommentError
  | UnidentifiedWriteError
  | UnrecordedCommentDeletionError;

/**
 * Defines the failures the posting route returns in place of a review it posted and recorded.
 */
export type ReviewPostingError =
  | DuplicateWriteError
  | IllegalTransition
  | LedgerBusy
  | LedgerReadOnly
  | LedgerSaveError
  | LedgerUnreadable
  | MissingReviewBodyError
  | OutcomeUnknownError
  | UnidentifiedWriteError
  | UnrecordedOutcomeError
  | UnrecordedReviewError
  | UnverifiableWriteError
  | WriteFailedError;

/**
 * Defines the failures the posting route returns in place of a pending review it deleted and
 * recorded.
 */
export type PendingReviewDeletionError =
  | IllegalTransition
  | LedgerBusy
  | LedgerReadOnly
  | LedgerSaveError
  | LedgerUnreadable
  | PostedCommentError
  | UnidentifiedWriteError
  | UnrecordedReviewDeletionError;

/**
 * Defines the call that sends a review to GitHub.
 */
export type SendReview = () => Result<PostedReview, PostedCommentError>;

/**
 * Defines one attempt to post a review, as the posting route records it in the ledger.
 */
export interface ReviewAttempt {
  /**
   * The moved items the review carries in its body alone, with no inline comment of their own.
   *
   * GitHub keeps no comment for an item that appears only in a review's body, so nothing on GitHub
   * records that the review carries it.
   */
  readonly bodyOnlyItems: readonly ItemKey[];
  readonly confirmedAbsent: boolean;
  readonly event: null | ReviewEvent;
  /**
   * The items the attempt moves to posting before it sends the review.
   */
  readonly movedItems: readonly ItemKey[];
  /**
   * The items the review posts, which can include items the attempt did not move.
   */
  readonly postedItems: readonly ItemKey[];
  readonly readState: () => ReturnType<IPostingGitHub['getReviewState']>;
  readonly send: SendReview;
  /**
   * The items the call sends with their content, which is empty where it submits a review already
   * on GitHub.
   *
   * GitHub's create-review response returns no comment ids, so the route finds the comment the call
   * creates for an item only by what the call sent.
   */
  readonly sentItems: readonly ReviewPostingItem[];
  readonly write: RecordedWrite;
}

/**
 * Defines a review the posting route is about to post, before its payload is identified and the
 * read of its state is bound to it.
 */
export interface PlannedReview extends Omit<ReviewAttempt, 'readState' | 'write'> {
  readonly body: string;
  readonly owner: string;
  readonly pullRequest: number;
  readonly repo: string;
  readonly resource: string;
}

/**
 * Defines the command a posting route builds for a write, with the body, the event and the write
 * class the review-write recognizer must read back from it.
 */
export interface ReviewRecognition {
  readonly body: string;
  readonly command: string;
  readonly event: null | ReviewEvent;
  readonly writeClass: WriteIdentity['writeClass'];
}

/**
 * Defines the command a {@link WriteRecorder} identifies a write from, with the pull request whose
 * ledger records it.
 */
export interface RecordedWritePlan extends ReviewRecognition {
  readonly pullRequest: number;
}

/**
 * Defines a write identified in full: the ledger key and the repository it belongs to, and the
 * {@link RecordedWrite} that records its outcomes.
 */
export interface IdentifiedWrite {
  readonly key: LedgerKey;
  readonly repository: NonNullable<ReviewWriteCall['gitHubRepository']>;
  readonly write: RecordedWrite;
}

/**
 * Defines the ledger that holds a review write's saved move and record, or the refused move or
 * failed save that stopped it.
 */
export type SavedLedger = Result<ReviewLedger, IllegalTransition | LedgerSaveError>;

/**
 * Defines a review attempt GitHub did not confirm, with the failure the call returned.
 */
export interface FailedReview {
  readonly attempt: ReviewAttempt;
  readonly cause: PostedCommentError;
}

/**
 * Defines a review attempt GitHub confirmed, with the review it returned.
 */
export interface CreatedReview {
  readonly attempt: ReviewAttempt;
  readonly review: PostedReview;
}

/**
 * Defines a review GitHub confirmed as submitted, with the event it was submitted with.
 */
export interface PublishedReview extends CreatedReview {
  readonly event: ReviewEvent;
}

/**
 * Defines the state the ledger records a review write in, with the review's id once GitHub posted
 * it.
 */
export type ReviewWriteOutcome =
  | {
      readonly githubCommentId: null;
      readonly state: Exclude<WriteState, typeof WriteState.Posted>;
    }
  | {
      readonly githubCommentId: number;
      readonly state: typeof WriteState.Posted;
    };

/**
 * Defines a review attempt GitHub did not confirm, with the failed or unknown outcome it ends in.
 */
export interface UnpostedReview {
  readonly attempt: ReviewAttempt;
  readonly unposted: UnpostedOutcome;
}

interface EditedReviewBodyFields {
  readonly payloadHash: Hash;
  readonly removedItems: readonly ItemKey[];
  readonly reviewId: number;
}

/**
 * Defines the outcome of a review body edit: either the live body already held the new one and
 * nothing was sent, or the edit was sent and the edited review is returned with the precondition
 * the edit was checked under.
 */
export type EditedReviewBody =
  | (EditedReviewBodyFields & {
      readonly isChanged: false;
      readonly precondition?: never;
      readonly review?: never;
    })
  | (EditedReviewBodyFields & {
      readonly isChanged: true;
      readonly precondition: EditPrecondition;
      readonly review: PostedReview;
    });

/**
 * Defines the failures a review body edit returns in place of an {@link EditedReviewBody}.
 */
export type ReviewBodyEditError =
  | GraphqlReadError
  | IllegalTransition
  | LedgerBusy
  | LedgerReadOnly
  | LedgerSaveError
  | LedgerUnreadable
  | OutcomeUnknownError
  | ReviewBodyEditedSincePosted
  | ReviewNotViewersError
  | UnidentifiedWriteError
  | UnrecordedOutcomeError
  | UnrecordedReviewError
  | WriteFailedError;

/**
 * Defines a review body edit a {@link RecordedReviewBody} is about to make, with the body read
 * under the ledger lock, the call that sends the new body and the {@link RecordedWrite} that
 * records it.
 */
export interface ReviewBodyEdit {
  readonly body: string;
  /**
   * The body of the review on GitHub, as read under the ledger lock.
   */
  readonly live: string;
  readonly removedItems: readonly ItemKey[];
  readonly reviewId: number;
  readonly send: SendReview;
  readonly write: RecordedWrite;
}

/**
 * Defines a review body edit with the precondition it was checked under.
 */
export interface CheckedReviewBodyEdit {
  readonly edit: ReviewBodyEdit;
  readonly precondition: EditPrecondition;
}
