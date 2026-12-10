import type { Result } from '@tooling/lib/errors';
import type { GitHubRepository, RecordPostedCommentOptions } from '@tooling/monorepo/model';
import type {
  PostingRoute,
  RecordedReviewBody,
  ReviewAddress,
} from '@tooling/monorepo/model/github/reviews/posting';

import type { PostFeedbackUnreadableBodyError } from './errors.mts';
import type {
  PostFeedbackArgumentsSchema,
  ReplyBatchArgumentsSchema,
  ReplyBatchFileSchema,
} from './schemas.mts';
import type { z } from 'zod';

export type PostFeedbackArguments = z.infer<typeof PostFeedbackArgumentsSchema>;

export type PostFeedbackReplyBatchArguments = z.infer<typeof ReplyBatchArgumentsSchema>;

export type ReplyBatchEntries = z.infer<typeof ReplyBatchFileSchema>;

/**
 * Defines the arguments of a post-feedback invocation: a reply batch's or another command's.
 */
export type PostFeedbackInvocation = PostFeedbackArguments | PostFeedbackReplyBatchArguments;

/**
 * Defines the post-feedback arguments of a comment, a reply or an edit of a comment, which is every
 * invocation but an edit that names a review.
 */
export type PostFeedbackRouteArguments = Extract<
  PostFeedbackArguments,
  { readonly reviewId?: undefined }
>;

/**
 * Defines the post-feedback arguments of an edit that rewrites a submitted review's body.
 */
export type PostFeedbackReviewEditArguments = Extract<
  PostFeedbackArguments,
  { readonly reviewId: number }
>;

/**
 * Defines the part of the review route the post-feedback command writes a review body through.
 */
export interface PostFeedbackReviewRoute {
  review(address: ReviewAddress): { readonly body: Pick<RecordedReviewBody, 'replace'> };
}

/**
 * Defines what the post-feedback command reaches outside its arguments: the repository it falls
 * back on, the reader of a body file, the review procedure log and the routes it writes through.
 */
export interface PostFeedbackEnvironment {
  readonly originRepository: GitHubRepository | null;
  readonly readBody: (path: string) => Result<string, PostFeedbackUnreadableBodyError>;
  readonly recordPostedComment: (options: Omit<RecordPostedCommentOptions, 'startedAt'>) => void;
  readonly reviewRoute: PostFeedbackReviewRoute;
  readonly route: Pick<
    PostingRoute,
    'editIssueComment' | 'editReviewComment' | 'postComment' | 'postReplies' | 'postReply'
  >;
}
