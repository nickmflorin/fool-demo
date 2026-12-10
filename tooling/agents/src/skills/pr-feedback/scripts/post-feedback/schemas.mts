import { z } from 'zod';
import type { GitHubRepository } from '@tooling/monorepo/model';

import {
  FeedbackCommentKind,
  FeedbackCommentKinds,
  PostFeedbackCommand,
  PostFeedbackCommands,
} from './constants.mts';

const RepositoryPattern = /^(?<owner>[A-Za-z0-9][\w.-]*)\/(?<repository>[A-Za-z0-9][\w.-]*)$/;

const PositiveIntegerPattern = /^[1-9]\d*$/;

const BodySchema = z.union(
  [
    z
      .object({
        body: z.string().refine(text => text.trim() !== ''),
        bodyFile: z.undefined(),
      })
      .strict()
      .transform(({ body }) => ({ path: undefined, text: body })),
    z
      .object({ body: z.undefined(), bodyFile: z.string() })
      .strict()
      .transform(({ bodyFile }) => ({ path: bodyFile, text: undefined })),
  ],
  {
    errorMap: () => ({
      message: 'pass exactly one of --body (with text) or --body-file (- reads stdin)',
    }),
  },
);

const PullRequestSchema = z
  .string({ required_error: '--pull-request is required' })
  .regex(PositiveIntegerPattern, '--pull-request must be a positive integer')
  .transform(Number);

const CommentIdSchema = z
  .string({ required_error: '--comment is required' })
  .regex(PositiveIntegerPattern, '--comment must be a positive integer')
  .transform(Number);

const ReviewIdSchema = z
  .string()
  .regex(PositiveIntegerPattern, '--review must be a positive integer')
  .transform(Number);

const KindSchema = z.nativeEnum(FeedbackCommentKind, {
  message: `--kind is required and must be ${FeedbackCommentKinds.join(' or ')}`,
});

const RepositorySchema = z
  .string()
  .optional()
  .transform((value, context): GitHubRepository | null => {
    if (value === undefined) {
      return null;
    }
    const { groups } = RepositoryPattern.exec(value) ?? { groups: undefined };
    if (groups === undefined) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: '--repository must be owner/name' });
      return z.NEVER;
    }
    return { owner: groups.owner, repository: groups.repository };
  });

const SharedShape = {
  body: BodySchema,
  confirmedAbsent: z.boolean(),
  pullRequest: PullRequestSchema,
  repository: RepositorySchema,
} as const;

/**
 * Defines the post-feedback arguments of a reply batch as the command line carries them.
 */
export const ReplyBatchArgumentsSchema = z
  .object({
    batchFile: z.string({ required_error: '--batch-file is required' }),
    command: z.literal(PostFeedbackCommand.ReplyBatch),
    confirmedAbsent: SharedShape.confirmedAbsent,
    pullRequest: SharedShape.pullRequest,
    repository: SharedShape.repository,
  })
  .strict();

const ReplyBatchEntrySchema = z
  .object({
    body: z
      .string()
      .refine(text => text.trim() !== '', 'the body is empty')
      .transform(text => text.trimEnd()),
    commentId: z.number().int().positive(),
  })
  .strict();

/**
 * Defines the replies of a reply batch as its batch file stores them.
 */
export const ReplyBatchFileSchema = z.tuple([ReplyBatchEntrySchema]).rest(ReplyBatchEntrySchema);

/**
 * Defines the post-feedback arguments of every command but a reply batch as the command line
 * carries them, narrowed by command and, for an edit, by whether it names a review or a comment.
 *
 * The comment id travels as `commentId`.
 *
 * Zod's `z.discriminatedUnion` admits one member per value of the discriminator, so the two forms
 * of an edit share one member. The transform that follows the parse handles every command, telling
 * the two forms of an edit apart and refusing an edit that names both a review and a comment or
 * neither.
 */
export const PostFeedbackArgumentsSchema = z
  .discriminatedUnion(
    'command',
    [
      z
        .object({
          ...SharedShape,
          answers: z.string().min(1, '--answers names an item id').optional(),
          command: z.literal(PostFeedbackCommand.Comment),
          commentId: z.undefined({ message: 'comment takes no --comment' }),
          kind: z.undefined({ message: 'comment takes no --kind' }),
          reviewId: z.undefined({ message: 'comment takes no --review' }),
        })
        .strict(),
      z
        .object({
          ...SharedShape,
          answers: z.undefined({ message: 'edit takes no --answers' }),
          command: z.literal(PostFeedbackCommand.Edit),
          commentId: CommentIdSchema.optional(),
          kind: KindSchema.optional(),
          reviewId: ReviewIdSchema.optional(),
        })
        .strict(),
      z
        .object({
          ...SharedShape,
          answers: z.undefined({ message: 'reply takes no --answers' }),
          command: z.literal(PostFeedbackCommand.Reply),
          commentId: CommentIdSchema,
          kind: z.undefined({ message: 'reply takes no --kind' }),
          reviewId: z.undefined({ message: 'reply takes no --review' }),
        })
        .strict(),
    ],
    {
      errorMap: () => ({
        message: `the command must be one of ${PostFeedbackCommands.join(', ')}`,
      }),
    },
  )
  .transform((args, context) => {
    switch (args.command) {
      case PostFeedbackCommand.Comment:
      case PostFeedbackCommand.Reply:
        return args;
      case PostFeedbackCommand.Edit:
        break;
    }
    if (args.reviewId !== undefined) {
      if (args.commentId !== undefined || args.kind !== undefined) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'an edit names --review alone, or --comment with --kind, never both',
        });
        return z.NEVER;
      }
      return { ...args, commentId: undefined, kind: undefined, reviewId: args.reviewId };
    }
    if (args.commentId === undefined) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'an edit names --review, or --comment with --kind',
      });
      return z.NEVER;
    }
    if (args.kind === undefined) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: `--kind is required and must be ${FeedbackCommentKinds.join(' or ')}`,
      });
      return z.NEVER;
    }
    return { ...args, commentId: args.commentId, kind: args.kind, reviewId: undefined };
  });
