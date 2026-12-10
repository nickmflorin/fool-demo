import type { Result } from '@tooling/lib/errors';

import type { GitHubPullRequestState, ReviewStateName } from './constants.mts';
import type {
  AbandonedReviewError,
  CommandNotStartedError,
  GitHubRefusedError,
  UnreadableResponseError,
  WithdrawnReviewError,
  WriteCooldownError,
} from './errors.mts';
import type {
  ReviewWriteRouteEndpoint,
  ReviewWriteRouteParts,
  WriteMethod,
} from '../../../config/pull-requests/review-write-classes.mts';
import type { MergeBaseOptions, RevisionRange } from '../../rebase/types.mts';
import type { FeedbackThreadInput, PullRequestFeedbackInput } from '../reviews/feedback/types.mts';
import type {
  DiffSide,
  ReviewEvent,
  SentReviewComment,
  Sha,
  Timestamp,
} from '../reviews/ledger/index.mts';

/**
 * Defines the failure of a command the git or the GitHub client ran.
 */
export interface CommandFailure extends Error {
  readonly args: readonly string[];
  readonly command: string;
  readonly detail: string;
  readonly status: null | number;
  readonly stdout: string;
}

/**
 * Describes a comment GitHub reports a write created or edited.
 */
export interface PostedComment {
  readonly id: number;
  /**
   * The address of the comment's page on GitHub.
   */
  readonly url: string;
}

/**
 * Defines the failure a comment or review write to GitHub returns.
 *
 * A failed write whose standard error ends in a 4xx status, or whose response body names a rate
 * limit, is returned as a {@link GitHubRefusedError}.
 */
export type PostedCommentError =
  | AbandonedReviewError
  | GraphqlReadError
  | WithdrawnReviewError
  | WriteCooldownError;

/**
 * Defines a write route to one repository, with the values of the route's named parts.
 */
export interface ReviewWriteRouteData<Endpoint extends ReviewWriteRouteEndpoint> {
  readonly endpoint: Endpoint;
  readonly owner: string;
  readonly parts: ReviewWriteRouteParts<Endpoint>;
  readonly repo: string;
}

/**
 * Defines the HTTP method and the path of one comment write.
 */
export interface ReviewWriteRequest {
  readonly method: WriteMethod;
  readonly path: string;
}

/**
 * Defines the failure a GraphQL read from GitHub returns.
 */
export type GraphqlReadError =
  | CommandFailure
  | CommandNotStartedError
  | GitHubRefusedError
  | UnreadableResponseError;

/**
 * Defines the pull request whose feedback {@link IReviewGitHubClient.getPullRequestFeedback} and
 * {@link IGitHubClient.getReviewThreads} read.
 */
export interface PullRequestFeedbackOptions {
  readonly owner: string;
  readonly pullRequest: number;
  readonly repo: string;
}

/**
 * Defines a pull request's feedback, as {@link IReviewGitHubClient.getPullRequestFeedback} reads
 * it, beside the pull request's author and the signed-in viewer.
 *
 * The read leaves out the ledger's availability, which only the caller knows.
 */
export type PullRequestFeedbackRead = Omit<
  PullRequestFeedbackInput,
  'claimedCommentIds' | 'ledgerAvailability' | 'threads'
>;

/**
 * Defines a pull request's author and the signed-in viewer.
 */
export type PullRequestParticipants = Pick<PullRequestFeedbackRead, 'author' | 'viewer'>;

/**
 * Defines the pull request whose feedback {@link IReviewGitHubClient.getPullRequestFeedback}
 * reads, and the participants it already knows.
 */
export interface PullRequestFeedbackReadOptions extends PullRequestFeedbackOptions {
  /**
   * The author and viewer a review-state read already holds, which spare the feedback read its
   * header query, or undefined to read them.
   *
   * Each query is a round trip to GitHub, and a second read of the header can answer differently
   * from the first where the pull request changed between them.
   */
  readonly participants?: PullRequestParticipants;
}

/**
 * Defines the review comment {@link IReviewGitHubClient.postReply} replies to, and the reply's
 * body.
 */
export interface PostReplyOptions {
  readonly body: string;
  readonly commentId: number;
  readonly owner: string;
  readonly pullRequest: number;
  readonly repo: string;
}

/**
 * Defines the pull request {@link IReviewGitHubClient.postComment} comments on, and the comment's
 * body.
 */
export interface PostCommentOptions {
  readonly body: string;
  readonly owner: string;
  readonly pullRequest: number;
  readonly repo: string;
}

/**
 * Defines the review comment {@link IReviewGitHubClient.editReviewComment} edits, and its new
 * body.
 */
export interface EditReviewCommentOptions {
  readonly body: string;
  readonly commentId: number;
  readonly owner: string;
  readonly repo: string;
}

/**
 * Defines the pull request conversation comment {@link IReviewGitHubClient.editIssueComment}
 * edits, and its new body.
 */
export interface EditIssueCommentOptions {
  readonly body: string;
  readonly commentId: number;
  readonly owner: string;
  readonly repo: string;
}

/**
 * Defines the review {@link IReviewGitHubClient.editReview} edits, and its new body.
 */
export interface EditReviewOptions {
  readonly body: string;
  readonly owner: string;
  readonly pullRequest: number;
  readonly repo: string;
  readonly reviewId: number;
}

/**
 * Defines the comment {@link IReviewGitHubClient.deleteIssueComment} or
 * {@link IReviewGitHubClient.deleteReviewComment} deletes.
 *
 * GitHub numbers issue comments and review comments in separate, overlapping id ranges, so the
 * method called, never the id, says which kind of comment the id names.
 */
export interface DeleteCommentOptions {
  readonly commentId: number;
  readonly owner: string;
  readonly repo: string;
}

/**
 * Defines the pull request whose review state {@link IReviewGitHubClient.getReviewState} reads.
 */
export interface ReviewStateOptions {
  readonly owner: string;
  readonly pullRequest: number;
  readonly repo: string;
}

/**
 * Defines the comment whose body {@link IReviewGitHubClient.getReviewComment} or
 * {@link IReviewGitHubClient.getIssueComment} reads.
 */
export interface GetCommentOptions {
  readonly commentId: number;
  readonly owner: string;
  readonly repo: string;
}

/**
 * Describes the line one of the signed-in viewer's review comments was written on, as GitHub
 * numbers it at the commit the comment was written on.
 */
export interface ViewerCommentAnchor {
  /**
   * The commit the line number counts lines in.
   */
  readonly commitSha: Sha;
  readonly line: number;
  readonly path: string;
  /**
   * The side of the diff the line is on, which GitHub reports on the comment's review thread rather
   * than on the comment.
   */
  readonly side: DiffSide;
}

/**
 * Defines the review thread one of the signed-in viewer's review comments sits in, and whether that
 * thread is resolved.
 */
export interface ReviewThreadPlacement {
  readonly isResolved: boolean;
  readonly threadId: string;
}

/**
 * Defines a comment of one of the signed-in viewer's reviews, with the review thread it sits in.
 *
 * GitHub reports a review comment's line and path on the comment, but its diff side and its
 * resolution on the thread that holds it. A comment therefore has an anchor only once a thread
 * places it.
 */
export interface ViewerReviewComment {
  /**
   * The line the comment was written on, or null where GitHub reports no such line or commit, or
   * the comment sits in no thread the read found.
   */
  readonly anchor: null | ViewerCommentAnchor;
  readonly body: string;
  readonly id: number;
  readonly isReply: boolean;
  /**
   * The review thread that holds the comment, or null where the thread read found the comment in
   * no thread.
   */
  readonly placement: null | ReviewThreadPlacement;
}

/**
 * Defines one of the signed-in viewer's reviews on a pull request, pending or submitted, with its
 * comments.
 */
export interface ViewerReview {
  readonly body: string;
  readonly comments: readonly ViewerReviewComment[];
  readonly commitSha: null | string;
  readonly id: number;
  readonly nodeId: string;
  readonly state: ReviewStateName;
  readonly submittedAt: null | string;
}

/**
 * Defines a pull request's review state, as {@link IReviewGitHubClient.getReviewState} reads it:
 * the pull request's own state beside the signed-in viewer's reviews on it and its review threads.
 */
export interface ReviewStateRead {
  readonly author: string;
  readonly baseSha: Sha;
  readonly headSha: Sha;
  readonly isDraft: boolean;
  readonly isReviewRequested: boolean;
  readonly reviews: readonly ViewerReview[];
  readonly state: GitHubPullRequestState;
  /**
   * The pull request's review threads, read with the review state so one run sweeps them once.
   *
   * Each sweep is a round trip to GitHub per page, and two sweeps of one run can disagree where a
   * thread changed between them.
   */
  readonly threads: readonly FeedbackThreadInput[];
  readonly updatedAt: Timestamp;
  readonly viewer: string;
}

/**
 * Describes a review GitHub reports a write created or submitted.
 */
export interface PostedReview {
  readonly id: number;
  readonly nodeId: string;
  readonly state: string;
}

/**
 * Defines a comment a new review carries, anchored to one line of the pull request's diff or to a
 * whole file.
 *
 * GitHub accepts a thread on a file with no line, and rejects a whole review where any of its
 * comments targets a line outside the diff.
 */
export type NewReviewComment = SentReviewComment;

/**
 * Defines the pull request {@link IReviewGitHubClient.createReview} reviews, and the review it
 * creates.
 */
export interface CreateReviewOptions {
  readonly body: string;
  readonly comments: readonly NewReviewComment[];
  readonly commitId: string;
  /**
   * The event the review is submitted with, or null to leave the review pending.
   */
  readonly event: null | ReviewEvent;
  readonly owner: string;
  readonly pullRequest: number;
  readonly repo: string;
}

/**
 * Defines the pending review {@link IReviewGitHubClient.submitReview} submits, and the body and
 * event it is submitted with.
 */
export interface SubmitReviewOptions {
  readonly body: string;
  readonly event: ReviewEvent;
  readonly owner: string;
  readonly pullRequest: number;
  readonly repo: string;
  readonly reviewId: number;
}

/**
 * Defines the pending review {@link IReviewGitHubClient.deletePendingReview} deletes.
 */
export interface DeletePendingReviewOptions {
  readonly owner: string;
  readonly pullRequest: number;
  readonly repo: string;
  readonly reviewId: number;
}

/**
 * Describes a comment's current body, as GitHub reports it.
 */
export interface CommentBodyRead {
  readonly body: string;
}

/**
 * Defines the patch ids `git patch-id --stable` printed for one diff.
 */
export interface PatchIdsRead {
  /**
   * The id of each file section of the diff, in the order git printed the sections, or null for a
   * section `git patch-id` printed nothing for.
   *
   * With `--stable`, a section's id does not depend on the sections around it.
   */
  readonly files: readonly (null | string)[];
  /**
   * The id of the whole diff, or null where `git patch-id` printed none.
   */
  readonly whole: null | string;
}

/**
 * Defines the git operations a review of a pull request reads a checkout through.
 *
 * @template E The failure each operation returns.
 */
export interface IReviewGitClient<E extends CommandFailure = CommandFailure> {
  getChangedPaths(range: RevisionRange): Result<readonly string[], E>;
  getMergeBase(options: MergeBaseOptions): Result<string, E>;
  /**
   * Reads the stable patch ids of a diff between two revisions, for the whole diff and for each of
   * its file sections, all from one diff read as bytes.
   *
   * The diff stays in bytes, because decoding it as UTF-8 maps every invalid byte sequence to the
   * same replacement character and would give two different files one id.
   */
  getPatchIds(range: RevisionRange): Result<PatchIdsRead, E>;
  /**
   * Reads the unified diff of a revision range, from the merge base of its two ends to its head.
   *
   * A diff from the merge base to the head is GitHub's three-dot pull request diff, so the lines it
   * shows are the lines GitHub accepts a review comment on.
   */
  getUnifiedDiff(range: RevisionRange): Result<string, E>;
}

/**
 * Defines the GitHub reads and writes a review of a pull request makes.
 */
export interface IReviewGitHubClient {
  /**
   * Creates a review on a pull request, submitted with its event or left pending where it has none.
   */
  createReview(options: CreateReviewOptions): Result<PostedReview, PostedCommentError>;
  /**
   * Deletes a comment from a pull request's conversation.
   */
  deleteIssueComment(options: DeleteCommentOptions): Result<null, PostedCommentError>;
  /**
   * Deletes a pending review from a pull request, with the comments it holds, unless the client's
   * cooldown records GitHub's secondary rate limit as in effect, where nothing is sent.
   */
  deletePendingReview(options: DeletePendingReviewOptions): Result<null, PostedCommentError>;
  /**
   * Deletes a review comment from a pull request.
   */
  deleteReviewComment(options: DeleteCommentOptions): Result<null, PostedCommentError>;
  /**
   * Replaces the body of a comment in a pull request's conversation.
   */
  editIssueComment(options: EditIssueCommentOptions): Result<PostedComment, PostedCommentError>;
  /**
   * Replaces the body of a review on a pull request.
   */
  editReview(options: EditReviewOptions): Result<PostedReview, PostedCommentError>;
  /**
   * Replaces the body of a review comment on a pull request.
   */
  editReviewComment(options: EditReviewCommentOptions): Result<PostedComment, PostedCommentError>;
  /**
   * Reads the current body of a comment in a pull request's conversation.
   */
  getIssueComment(options: GetCommentOptions): Result<CommentBodyRead, GraphqlReadError>;
  /**
   * Reads a pull request's author, the signed-in viewer, and the reviews and comments on it,
   * following every page, and takes the author and viewer from `participants` where given rather
   * than reading them.
   */
  getPullRequestFeedback(
    options: PullRequestFeedbackReadOptions,
  ): Result<PullRequestFeedbackRead, GraphqlReadError>;
  /**
   * Reads the current body of a review comment on a pull request.
   */
  getReviewComment(options: GetCommentOptions): Result<CommentBodyRead, GraphqlReadError>;
  /**
   * Reads a pull request's state, the signed-in viewer's reviews on it and its review threads,
   * following every page.
   */
  getReviewState(options: ReviewStateOptions): Result<ReviewStateRead, GraphqlReadError>;
  /**
   * Posts a comment to a pull request's conversation.
   */
  postComment(options: PostCommentOptions): Result<PostedComment, PostedCommentError>;
  /**
   * Posts a reply in the thread of a review comment on a pull request.
   */
  postReply(options: PostReplyOptions): Result<PostedComment, PostedCommentError>;
  /**
   * Submits a pending review on a pull request with a body and an event.
   */
  submitReview(options: SubmitReviewOptions): Result<PostedReview, PostedCommentError>;
}
