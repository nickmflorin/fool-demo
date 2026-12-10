import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import type { Result } from '@tooling/lib/errors';
import { parseJson } from '@tooling/lib/parse-json';
import { AgentReplyMarker } from '@tooling/monorepo/model';
import type {
  PostedWrite,
  PostingRouteError,
} from '@tooling/monorepo/model/github/reviews/posting';
import {
  EditPrecondition,
  UnrecordedWriteCause,
  UnverifiableWriteError,
} from '@tooling/monorepo/model/github/reviews/posting';

import type {
  PostFeedbackEnvironment,
  PostFeedbackReplyBatchArguments,
  PostFeedbackReviewEditArguments,
  PostFeedbackRouteArguments,
  ReplyBatchEntries,
} from './types.mts';

import { parsePostFeedbackArguments } from './arguments.mts';
import { FeedbackCommentKind, PostFeedbackCommand } from './constants.mts';
import { PostFeedbackInvalidBatchError } from './errors.mts';
import { ReplyBatchFileSchema } from './schemas.mts';

type RouteResult = Result<PostedWrite, PostingRouteError>;

const PreconditionNotices = Object.freeze({
  [EditPrecondition.Unchecked]: [
    'The edit was posted without checking the comment against a recorded body.',
  ],
  [EditPrecondition.Verified]: [],
} as const satisfies Record<EditPrecondition, readonly string[]>);

const ReviewPreconditionNotices = Object.freeze({
  [EditPrecondition.Unchecked]: [
    'The review body was rewritten without checking it against a recorded body.',
  ],
  [EditPrecondition.Verified]: [],
} as const satisfies Record<EditPrecondition, readonly string[]>);

const ConfirmedAbsentNotice =
  'Once the pull request on GitHub shows the write is absent, pass --confirmed-absent to post it.';

const recordingStatusOf = (posted: PostedWrite): 0 | 1 => {
  if (posted.recorded) {
    return 0;
  }
  switch (posted.reason.kind) {
    case UnrecordedWriteCause.LedgerReadOnly:
      stdout.error(
        `The write was posted and not recorded in the review ledger (${posted.ledger}).`,
      );
      return 0;
    case UnrecordedWriteCause.SaveFailed:
      stdout.error(
        'The write was posted and its record in the review ledger failed, so do not post it ' +
          `again: ${posted.reason.cause.message}`,
      );
      return 1;
  }
};

interface PostedByOptions {
  readonly body: string;
  readonly confirmedAbsent: boolean;
  readonly owner: string;
  readonly repo: string;
}

const editedBy = (
  invocation: Extract<
    PostFeedbackRouteArguments,
    { readonly command: typeof PostFeedbackCommand.Edit }
  >,
  { body, confirmedAbsent, owner, repo }: PostedByOptions,
  { route }: PostFeedbackEnvironment,
): RouteResult => {
  switch (invocation.kind) {
    case FeedbackCommentKind.Issue:
      return route.editIssueComment({
        body,
        commentId: invocation.commentId,
        confirmedAbsent,
        owner,
        pullRequest: invocation.pullRequest,
        repo,
      });
    case FeedbackCommentKind.Review:
      return route.editReviewComment({
        body,
        commentId: invocation.commentId,
        confirmedAbsent,
        owner,
        pullRequest: invocation.pullRequest,
        repo,
      });
  }
};

const postedBy = (
  invocation: PostFeedbackRouteArguments,
  options: PostedByOptions,
  environment: PostFeedbackEnvironment,
): RouteResult => {
  switch (invocation.command) {
    case PostFeedbackCommand.Comment:
      return environment.route.postComment({
        ...options,
        body:
          invocation.answers === undefined
            ? options.body
            : AgentReplyMarker.of(options.body).answering(invocation.answers),
        pullRequest: invocation.pullRequest,
      });
    case PostFeedbackCommand.Edit:
      return editedBy(invocation, options, environment);
    case PostFeedbackCommand.Reply:
      return environment.route.postReply({
        ...options,
        commentId: invocation.commentId,
        pullRequest: invocation.pullRequest,
      });
  }
};

const reviewEditedBy = (
  { pullRequest, reviewId }: PostFeedbackReviewEditArguments,
  { body, owner, repo }: Pick<PostedByOptions, 'body' | 'owner' | 'repo'>,
  { reviewRoute }: PostFeedbackEnvironment,
): 0 | 1 => {
  const edited = reviewRoute.review({ owner, pullRequest, repo, reviewId }).body.replace(body);
  if (edited.error !== undefined) {
    stdout.error(edited.error.message);
    return 1;
  }
  if (!edited.data.isChanged) {
    stdout.write(`${edited.data.reviewId} unchanged`);
    return 0;
  }
  stdout.write(`${edited.data.reviewId} changed`);
  for (const notice of ReviewPreconditionNotices[edited.data.precondition]) {
    stdout.error(notice);
  }
  return 0;
};

const replyBatchOf = (text: string): Result<ReplyBatchEntries, PostFeedbackInvalidBatchError> => {
  const json = parseJson(text);
  if (json.error !== undefined) {
    return {
      error: new PostFeedbackInvalidBatchError({
        cause: json.error,
        detail: 'the file is not JSON',
      }),
    };
  }
  const parsed = ReplyBatchFileSchema.safeParse(json.data);
  if (!parsed.success) {
    return {
      error: new PostFeedbackInvalidBatchError({
        detail: parsed.error.issues
          .map(({ message, path }) =>
            path.length === 0 ? message : `entry ${path.join('.')}: ${message}`,
          )
          .join('; '),
      }),
    };
  }
  return { data: parsed.data };
};

const batchRepliedBy = (
  { batchFile, confirmedAbsent, pullRequest }: PostFeedbackReplyBatchArguments,
  { owner, repo }: Pick<PostedByOptions, 'owner' | 'repo'>,
  { readBody, route }: PostFeedbackEnvironment,
): 0 | 1 => {
  const file = readBody(batchFile);
  if (file.error !== undefined) {
    stdout.error(`The reply batch could not be read from ${batchFile}.`);
    return 1;
  }
  const batch = replyBatchOf(file.data);
  if (batch.error !== undefined) {
    stdout.error(batch.error.message);
    return 1;
  }
  const { failed, landed } = route.postReplies({
    confirmedAbsent,
    entries: batch.data,
    owner,
    pullRequest,
    repo,
  });
  const statuses = landed.map(posted => {
    stdout.write(`${posted.comment.id} ${posted.comment.url}`);
    return recordingStatusOf(posted);
  });
  if (failed === null) {
    return statuses.includes(1) ? 1 : 0;
  }
  stdout.error(
    `The reply batch stopped at entry ${landed.length} (comment ${failed.entry.commentId}) ` +
      `after ${landed.length} landed: ${failed.error.message}`,
  );
  if (failed.error instanceof UnverifiableWriteError) {
    stdout.error(ConfirmedAbsentNotice);
  }
  return 1;
};

/**
 * Runs the post-feedback command over its arguments and returns the exit status.
 *
 * The command refuses a body that is blank once resolved. The status is 0 for a help request, 2 for
 * invalid arguments and 1 for a refused or failed write, and a refusal for a ledger that cannot be
 * checked adds a line naming `--confirmed-absent`.
 *
 * An edit naming a review rewrites that review's body and prints `<reviewId> changed` or
 * `<reviewId> unchanged` on stdout with the status 0, and a changed body rewritten with its
 * precondition unchecked adds a note on stderr. It never asks for `--confirmed-absent`: GitHub sets
 * a review's body idempotently, so rerunning an edit whose outcome is unknown is safe.
 *
 * Any other posted write prints `<id> <url>` on stdout, an edit posted with its precondition
 * unchecked adds a note on stderr, and a posted conversation comment is handed to the review
 * procedure log, each whether or not the write is recorded. The write's record decides the rest:
 *
 * 1. **Recorded**: the status is 0.
 * 2. **Unrecorded on a newer or unreadable ledger**: the status is 0, with a note on stderr.
 * 3. **Unrecorded because the ledger save failed**: the status is 1, with the cause on stderr,
 *    because GitHub would carry a retried post twice.
 *
 * A reply batch posts its entries in order and stops at the first that is refused or fails, naming
 * that entry on stderr with the status 1. It prints `<id> <url>` for each reply that landed, and
 * each landed reply's record decides the status as a single write's does. A batch file that cannot
 * be read or is invalid posts nothing, with the status 1.
 */
export const main = (argv: readonly string[], environment: PostFeedbackEnvironment): 0 | 1 | 2 => {
  const parsed = parsePostFeedbackArguments(argv);
  if (parsed.error !== undefined) {
    return exitStatusOf(parsed.error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const invocation = parsed.data;
  const repository = invocation.repository ?? environment.originRepository;
  if (repository === null) {
    stdout.error('The repository is not named by --repository or by the checkout origin remote.');
    return 1;
  }
  if (invocation.command === PostFeedbackCommand.ReplyBatch) {
    return batchRepliedBy(
      invocation,
      { owner: repository.owner, repo: repository.repository },
      environment,
    );
  }
  const body =
    invocation.body.path === undefined
      ? { data: invocation.body.text }
      : environment.readBody(invocation.body.path);
  if (body.error !== undefined) {
    stdout.error(body.error.message);
    return 1;
  }
  const text = body.data.trimEnd();
  if (text.trim() === '') {
    stdout.error('The comment body is empty.');
    return 1;
  }
  if (invocation.reviewId !== undefined) {
    return reviewEditedBy(
      invocation,
      { body: text, owner: repository.owner, repo: repository.repository },
      environment,
    );
  }
  const posted = postedBy(
    invocation,
    {
      body: text,
      confirmedAbsent: invocation.confirmedAbsent,
      owner: repository.owner,
      repo: repository.repository,
    },
    environment,
  );
  if (posted.error !== undefined) {
    stdout.error(posted.error.message);
    if (posted.error instanceof UnverifiableWriteError) {
      stdout.error(ConfirmedAbsentNotice);
    }
    return 1;
  }
  stdout.write(`${posted.data.comment.id} ${posted.data.comment.url}`);
  const preconditionNotices =
    posted.data.precondition === null ? [] : PreconditionNotices[posted.data.precondition];
  for (const notice of preconditionNotices) {
    stdout.error(notice);
  }
  if (invocation.command === PostFeedbackCommand.Comment) {
    environment.recordPostedComment({ body: text, pullRequest: invocation.pullRequest });
  }
  return recordingStatusOf(posted.data);
};
