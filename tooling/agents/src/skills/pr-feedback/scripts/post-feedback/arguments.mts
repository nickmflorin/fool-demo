import { ArgumentsError, ArgumentsErrorKind, Command, Option } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import {
  PostFeedbackRoute,
  PostFeedbackValueFlag,
} from '@tooling/monorepo/config/pull-requests/post-feedback-route';

import type { PostFeedbackInvocation } from './types.mts';

import { FeedbackCommentKinds, PostFeedbackCommand, PostFeedbackCommands } from './constants.mts';
import { PostFeedbackArgumentsSchema, ReplyBatchArgumentsSchema } from './schemas.mts';

const PostFeedbackCommandLine = Command.named(PostFeedbackRoute.script)
  .argument('<command>', `what to post: ${PostFeedbackCommands.join(', ')}`)
  .requiredOption(
    `${PostFeedbackValueFlag.PullRequest} <number>`,
    'the pull request the comment belongs to',
  )
  .option(`${PostFeedbackValueFlag.Comment} <id>`, 'the comment to reply to or edit')
  .option(`${PostFeedbackValueFlag.Review} <id>`, 'the review whose body an edit rewrites')
  .option(
    `${PostFeedbackValueFlag.Kind} <kind>`,
    `the kind of comment an edit changes: ${FeedbackCommentKinds.join(' or ')}`,
  )
  .option(`${PostFeedbackValueFlag.Body} <text>`, 'the comment body')
  .option(
    `${PostFeedbackValueFlag.Answers} <id>`,
    'the feedback item a comment answers, written into its agent reply marker',
  )
  .addOption(
    new Option(
      '--confirmed-absent',
      'the earlier post with an unknown outcome was checked and did not land, so post it again',
    ).default(false),
  )
  .option(
    `${PostFeedbackValueFlag.BodyFile} <path>`,
    'a file holding the comment body, or - for stdin',
  )
  .option(
    `${PostFeedbackValueFlag.BatchFile} <path>`,
    'a JSON file holding the replies of a reply-batch, or - for stdin',
  )
  .option(
    `${PostFeedbackValueFlag.Repository} <owner/name>`,
    "the repository, instead of the checkout's origin remote",
  );

/**
 * Parses the post-feedback command line into its arguments, validating a reply batch's through
 * {@link ReplyBatchArgumentsSchema} and every other command's through
 * {@link PostFeedbackArgumentsSchema}, or into an {@link ArgumentsError}.
 *
 * A reply batch takes no `--comment`, `--body` or `--body-file`, and no other command takes
 * `--batch-file`.
 */
export const parsePostFeedbackArguments = (
  argv: readonly string[],
): Result<PostFeedbackInvocation, ArgumentsError> => {
  const { data, error } = PostFeedbackCommandLine.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  if (data.positionals[0] === PostFeedbackCommand.ReplyBatch) {
    if (
      data.options.comment !== undefined ||
      data.options.body !== undefined ||
      data.options.bodyFile !== undefined
    ) {
      return {
        error: new ArgumentsError({
          detail: 'reply-batch takes no --comment, --body or --body-file',
          kind: ArgumentsErrorKind.Invalid,
        }),
      };
    }
    const batch = ReplyBatchArgumentsSchema.safeParse({
      batchFile: data.options.batchFile,
      command: data.positionals[0],
      confirmedAbsent: data.options.confirmedAbsent,
      pullRequest: data.options.pullRequest,
      repository: data.options.repository,
    });
    if (!batch.success) {
      return {
        error: new ArgumentsError({
          detail: batch.error.issues.map(issue => issue.message).join('; '),
          kind: ArgumentsErrorKind.Invalid,
        }),
      };
    }
    return { data: batch.data };
  }
  if (data.options.batchFile !== undefined) {
    return {
      error: new ArgumentsError({
        detail:
          `${PostFeedbackValueFlag.BatchFile} belongs to the ` +
          `${PostFeedbackCommand.ReplyBatch} command`,
        kind: ArgumentsErrorKind.Invalid,
      }),
    };
  }
  const parsed = PostFeedbackArgumentsSchema.safeParse({
    answers: data.options.answers,
    body: { body: data.options.body, bodyFile: data.options.bodyFile },
    command: data.positionals[0],
    commentId: data.options.comment,
    confirmedAbsent: data.options.confirmedAbsent,
    kind: data.options.kind,
    pullRequest: data.options.pullRequest,
    repository: data.options.repository,
    reviewId: data.options.review,
  });
  if (!parsed.success) {
    return {
      error: new ArgumentsError({
        detail: parsed.error.issues.map(issue => issue.message).join('; '),
        kind: ArgumentsErrorKind.Invalid,
      }),
    };
  }
  return { data: parsed.data };
};
