import type { Result } from '@tooling/lib/errors';
import type { Subset } from '@tooling/lib/types';

import type {
  DuplicatePostBodyRowSource,
  DuplicatePostKind,
  DuplicatePostRepair,
  DuplicatePostRepairs,
} from '../../../../config/pull-requests/duplicate-posts.mts';
import type { FeedbackCommentInput, FeedbackThreadInput } from '../feedback/types.mts';
import type { DiffSide, DuplicateItem } from '../ledger/index.mts';
import type {
  CommentDeletionError,
  DeletedComment,
  EditedReviewBody,
  PostedWrite,
  PostingRoute,
  PostingRouteError,
  PullRequestComment,
  PullRequestCommentAddress,
  RecordedReviewBody,
  ReviewAddress,
  ReviewBodyEditError,
} from '../posting/index.mts';

/**
 * Defines the members of a review ledger that {@link DuplicatePosts} reads.
 */
export interface DuplicatePostsLedger {
  duplicateItemsOf(githubReviewId: number): readonly DuplicateItem[];
  readonly recordedReviewIds: ReadonlySet<number>;
  /**
   * The ids of the comments a ledger item or write already accounts for.
   */
  readonly reviewClaimedCommentIds: ReadonlySet<number>;
}

/**
 * Defines a comment of a review, with the anchor it carries, as {@link DuplicatePosts} reads it.
 *
 * The anchor names the commit the comment was raised on, because the same line number on a later
 * head is different code, so a comment raised again in a later round is not a duplicate.
 */
export interface DuplicatePostsReviewComment {
  readonly anchor: null | {
    readonly commitSha: string;
    readonly line: number;
    readonly path: string;
    readonly side: DiffSide;
  };
  readonly body: string;
  readonly id: number;
  readonly isReply: boolean;
}

/**
 * Defines a review of the pull request as {@link DuplicatePosts} reads it.
 */
export interface DuplicatePostsReview {
  readonly body: string;
  readonly comments: readonly DuplicatePostsReviewComment[];
  readonly id: number;
  /**
   * The time the review was submitted, or null while it is pending.
   */
  readonly submittedAt: null | string;
}

/**
 * Defines what {@link DuplicatePosts} compares: the viewer's reviews, threads and conversation
 * comments, with the ledger that names the copies to keep.
 */
export interface DuplicatePostsInputs {
  readonly conversationComments: readonly FeedbackCommentInput[];
  readonly ledger: DuplicatePostsLedger;
  readonly reviews: readonly DuplicatePostsReview[];
  readonly threads: readonly FeedbackThreadInput[];
  readonly viewer: string;
}

export interface DuplicatePostsBodyRowRef {
  readonly itemId: string;
  readonly reviewId: number;
}

export interface DuplicatePostsCommentRef {
  readonly commentId: number;
}

export interface DuplicatePostsReviewRef {
  readonly reviewId: number;
}

/**
 * Defines the fields every repeated post shares: its kind, the post kept and the post repeated.
 */
export interface DuplicatePostFindingOf<Kind extends DuplicatePostKind, Ref> {
  readonly kept: Ref;
  readonly kind: Kind;
  readonly repeated: Ref;
}

type RepairOf<Kind extends DuplicatePostKind> = (typeof DuplicatePostRepairs)[Kind];

/**
 * Defines the kinds of post that sit in a review thread: an inline comment and a reply.
 */
export type ThreadCommentKind = Subset<
  DuplicatePostKind,
  typeof DuplicatePostKind.InlineComment | typeof DuplicatePostKind.Reply
>;

/**
 * Defines a row of a review's body that repeats an earlier row of the same body.
 */
export type BodyRowDuplicate = DuplicatePostFindingOf<
  typeof DuplicatePostKind.BodyRow,
  DuplicatePostsBodyRowRef
> & {
  readonly repair: RepairOf<typeof DuplicatePostKind.BodyRow>;
  readonly source: DuplicatePostBodyRowSource;
};

/**
 * Defines a conversation comment that repeats an earlier one.
 */
export type ConversationCommentDuplicate = DuplicatePostFindingOf<
  typeof DuplicatePostKind.ConversationComment,
  DuplicatePostsCommentRef
> & {
  readonly repair: RepairOf<typeof DuplicatePostKind.ConversationComment>;
};

/**
 * Defines an inline comment or a reply that repeats an earlier one.
 */
export type ThreadCommentDuplicate<Kind extends ThreadCommentKind> = DuplicatePostFindingOf<
  Kind,
  DuplicatePostsCommentRef
> &
  ({ readonly repair: RepairOf<Kind> } | { readonly repair: typeof DuplicatePostRepair.Rewrite });

/**
 * Defines a submitted review that repeats an earlier one.
 */
export type ReviewDuplicate = DuplicatePostFindingOf<
  typeof DuplicatePostKind.Review,
  DuplicatePostsReviewRef
> & {
  readonly repair: RepairOf<typeof DuplicatePostKind.Review>;
};

/**
 * Defines a repeated post found on a pull request, of any kind.
 */
export type DuplicatePostFinding =
  | BodyRowDuplicate
  | ConversationCommentDuplicate
  | ReviewDuplicate
  | ThreadCommentDuplicate<typeof DuplicatePostKind.InlineComment>
  | ThreadCommentDuplicate<typeof DuplicatePostKind.Reply>;

/**
 * Defines a repeated post whose repair is a rewrite to a pointer at the copy kept.
 */
export type RewrittenDuplicate = Extract<
  DuplicatePostFinding,
  { readonly repair: typeof DuplicatePostRepair.Rewrite }
>;

/**
 * Defines the rewritten duplicate a pointer is built for, and the pull request it is on.
 */
export interface DuplicatePointerOptions {
  readonly finding: RewrittenDuplicate;
  readonly owner: string;
  readonly pullRequest: number;
  readonly repo: string;
}

/**
 * Defines what a search for repeats reads from a member: the id that orders its copies, the key
 * that makes two copies the same, whether it is the copy to keep, and whether two copies may pair.
 */
export interface DuplicateSelection<Member> {
  readonly idOf: (member: Member) => number;
  readonly isNamed: (member: Member) => boolean;
  readonly isPairable: (pair: DuplicatePair<Member>) => boolean;
  readonly keyOf: (member: Member) => string;
}

/**
 * Defines a repeated member beside the member it repeats, which is kept.
 */
export interface DuplicatePair<Member> {
  readonly kept: Member;
  readonly repeated: Member;
}

/**
 * Defines what a pair of thread comments is judged against: the ledger, the thread each comment
 * sits in and the signed-in viewer.
 */
export interface DuplicateThreadContext {
  readonly ledger: DuplicatePostsLedger;
  readonly threadOf: ReadonlyMap<number, FeedbackThreadInput>;
  readonly viewer: string;
}

/**
 * Defines a repeated post whose repair is a delete.
 */
export type DeletedDuplicate = Extract<
  DuplicatePostFinding,
  { readonly repair: typeof DuplicatePostRepair.Delete }
>;

/**
 * Defines a repeated inline comment or reply whose repair is a rewrite to a pointer.
 */
export type RewrittenCommentDuplicate = Extract<
  RewrittenDuplicate,
  { readonly kind: ThreadCommentKind }
>;

/**
 * Defines a repeated submitted review whose repair is a rewrite to a pointer.
 */
export type RewrittenReviewDuplicate = Extract<
  RewrittenDuplicate,
  { readonly kind: typeof DuplicatePostKind.Review }
>;

/**
 * Defines the repairs to make for a set of repeated posts, grouped by how each is made: body rows
 * edited out of their review, posts deleted, and comments and reviews rewritten to a pointer.
 *
 * The plan holds findings rather than item ids, so each body row keeps its source, and it keeps one
 * finding per item id in a review.
 */
export interface DuplicatePostsRepairPlan {
  readonly bodyRowsByReview: ReadonlyMap<number, readonly BodyRowDuplicate[]>;
  readonly commentRewrites: readonly RewrittenCommentDuplicate[];
  readonly deletions: readonly DeletedDuplicate[];
  readonly reviewRewrites: readonly RewrittenReviewDuplicate[];
}

/**
 * Defines what the repair needs of a review route: the rewrite of one review's body, either without
 * its repeated items or replaced whole.
 */
export interface DuplicateRepairReviewRoute {
  review(address: ReviewAddress): {
    readonly body: Pick<RecordedReviewBody, 'replace' | 'without'>;
  };
}

/**
 * Defines what the repair needs of a comment route: the recorded delete of one comment and the edit
 * of a review comment.
 */
export interface DuplicateRepairCommentRoute extends Pick<PostingRoute, 'editReviewComment'> {
  comment(address: PullRequestCommentAddress): Pick<PullRequestComment, 'delete'>;
}

/**
 * Defines the review route and the comment route a repair writes through.
 */
export interface DuplicateRepairOptions {
  readonly commentRoute: DuplicateRepairCommentRoute;
  readonly reviewRoute: DuplicateRepairReviewRoute;
}

/**
 * Defines the findings a repair applies and the pull request they were found on.
 */
export interface DuplicateRepairRequest {
  readonly findings: readonly DuplicatePostFinding[];
  readonly owner: string;
  readonly pullRequest: number;
  readonly repo: string;
}

/**
 * Defines the result of rewriting one review's body, with the item ids the rewrite removed and the
 * body-row findings that named them.
 */
export interface BodyEditOutcome {
  readonly itemIds: readonly string[];
  readonly result: Result<EditedReviewBody, ReviewBodyEditError>;
  readonly reviewId: number;
  readonly rows: readonly BodyRowDuplicate[];
}

/**
 * Defines the result of deleting one repeated comment, with the finding it answered.
 */
export interface DeletionOutcome {
  readonly finding: DeletedDuplicate;
  readonly result: Result<DeletedComment, CommentDeletionError>;
}

/**
 * Defines the result of rewriting one repeated review to a pointer, with the finding it answered.
 */
export interface ReviewRewriteOutcome {
  readonly finding: RewrittenReviewDuplicate;
  readonly result: Result<EditedReviewBody, ReviewBodyEditError>;
}

/**
 * Defines the result of rewriting one repeated comment or reply to a pointer, with the finding it
 * answered.
 */
export interface CommentRewriteOutcome {
  readonly finding: RewrittenCommentDuplicate;
  readonly result: Result<PostedWrite, PostingRouteError>;
}

/**
 * Defines the outcome of every body edit, deletion and rewrite a repair made.
 */
export interface DuplicateRepairReport {
  readonly bodyEdits: readonly BodyEditOutcome[];
  readonly commentRewrites: readonly CommentRewriteOutcome[];
  readonly deletions: readonly DeletionOutcome[];
  readonly reviewRewrites: readonly ReviewRewriteOutcome[];
}
