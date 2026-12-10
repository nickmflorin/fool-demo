/**
 * Defines the kinds of comment write the post-feedback command makes, a batch of replies included.
 */
export const PostFeedbackCommand = Object.freeze({
  Comment: 'comment',
  Edit: 'edit',
  Reply: 'reply',
  ReplyBatch: 'reply-batch',
} as const);

export type PostFeedbackCommand = (typeof PostFeedbackCommand)[keyof typeof PostFeedbackCommand];

export const PostFeedbackCommands = Object.freeze(Object.values(PostFeedbackCommand));

/**
 * Defines the kinds of comment that an edit can change.
 */
export const FeedbackCommentKind = Object.freeze({ Issue: 'issue', Review: 'review' } as const);

export type FeedbackCommentKind = (typeof FeedbackCommentKind)[keyof typeof FeedbackCommentKind];

export const FeedbackCommentKinds = Object.freeze(Object.values(FeedbackCommentKind));

/**
 * Defines the `--body-file` and `--batch-file` value that names standard input.
 */
export const StdinBodyPath = '-';
