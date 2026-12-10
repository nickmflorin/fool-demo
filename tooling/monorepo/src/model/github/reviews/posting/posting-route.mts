import type { Result } from '@tooling/lib/errors';
import { shellQuote } from '@tooling/lib/shell';

import type {
  PlannedWrite,
  PostedReplyBatch,
  PostedWrite,
  PostingAttempt,
  PostingEditOptions,
  PostingOutcome,
  PostingRetryOptions,
  PostingRouteAtOptions,
  PostingRouteError,
  PostRepliesOptions,
  PullRequestCommentAddress,
  TargetReadError,
  UnpostedOutcome,
} from './types.mts';
import type { PostCommentOptions, PostReplyOptions } from '../../client/index.mts';
import type { FeedbackCommentInput } from '../feedback/index.mts';
import type { LedgerKey } from '../ledger/index.mts';

import {
  RecordedWriteRefusal,
  RecordedWriteRefusals,
} from '../../../../config/pull-requests/ledger.mts';
import {
  ReviewWriteClass,
  ReviewWriteEndpoint,
  ReviewWriteTargetKind,
} from '../../../../config/pull-requests/review-write-classes.mts';
import { GitHubRefusedError, ReviewWriteRoute } from '../../client/index.mts';
import {
  LedgerAvailability,
  LedgerUnreadable,
  ReviewLedger,
  WriteState,
} from '../ledger/index.mts';
import { OneOffWrite } from '../one-off-write.mts';

import { EditPrecondition, UnrecordedWriteCause } from './constants.mts';
import { TargetEditedSincePosted, UnverifiableWriteError } from './errors.mts';
import { refusalErrorOf, unpostedOutcomeOf } from './outcomes.mts';
import { PullRequestComment } from './pull-request-comment.mts';
import { WriteRecorder } from './write-recorder.mts';

/**
 * Posts a comment, a reply, a batch of replies or an edit on a pull request through the GitHub
 * client, and records each write in the review ledger through a {@link WriteRecorder}. It also
 * addresses a comment, as a {@link PullRequestComment}, for the recorded delete.
 *
 * The route refuses a write the ledger records as posted, except a command comment such as
 * `/reviewing`, which tooling on GitHub acts on at each posting and which is therefore meant to be
 * posted again. The route posts a recorded reply or conversation comment again where GitHub answers
 * a read of its recorded comment as not found, and returns any other failure of that read.
 *
 * The route refuses a write the ledger records as posting or unknown unless the caller confirms
 * that the earlier post did not land. For a reply or a conversation comment so confirmed, the route
 * looks for the viewer's own comment carrying the posted body, in the answered comment's thread for
 * a reply, and returns a failure of that read. Where GitHub shows such a comment, the route records
 * the write as posted and refuses it as a duplicate, and refuses it unrecorded where the comment
 * has no database id. Where GitHub shows none, the route posts the write.
 *
 * The route records a write where the ledger is present, absent or names a quarantine. By product
 * decision, the route refuses a reply or a conversation comment that a ledger naming a quarantine
 * records nothing of unless the caller confirms it is absent from GitHub, because the record of
 * earlier posts went aside with the corrupt file and a retried write would post twice.
 *
 * Where the ledger is newer or unreadable, the route posts an edit unchecked and unrecorded,
 * refuses a reply or a conversation comment unless the caller confirms it is absent from GitHub,
 * and posts a command comment. The result reports the availability.
 *
 * The route refuses an edit where the ledger records the body the route posted and the target's
 * current body no longer matches it, and also where reading the target fails with such a record
 * present, because a failed check must not overwrite someone's edit. The route posts an edit with
 * no recorded body unchecked.
 *
 * The route records an edit under the ledger that already holds its payload hash, which it finds by
 * searching the repository's ledgers, and not under the caller's pull request, because GitHub's
 * edit routes name no pull request. Where that search fails, the route checks the edit against the
 * caller's own pull request's ledger instead, because a failed check must not overwrite someone's
 * edit.
 */
export class PostingRoute {
  readonly #options: PostingRouteAtOptions;
  readonly #recorder: WriteRecorder;

  private constructor(options: PostingRouteAtOptions) {
    this.#options = options;
    this.#recorder = WriteRecorder.at(options);
  }

  static #awaitsConfirmation({ confirmedAbsent, edited, isCommand }: PostingAttempt): boolean {
    return edited === null && !isCommand && !confirmedAbsent;
  }

  #attempted(
    ledger: ReviewLedger,
    { postedBody, send, write }: PostingAttempt,
    outcome: PostingOutcome,
  ): Result<PostedWrite, PostingRouteError> {
    const { data, error } = send(postedBody);
    if (error) {
      return write.outcomeSaved({ data: ledger }, unpostedOutcomeOf(error, write.payloadHash));
    }
    const recorded = write.saved(
      { data: ledger },
      { githubCommentId: data.id, state: WriteState.Posted },
    );
    const posted = { ...outcome, comment: data, payloadHash: write.payloadHash };
    if (recorded.error) {
      return {
        data: {
          ...posted,
          reason: { cause: recorded.error, kind: UnrecordedWriteCause.SaveFailed },
          recorded: false,
        },
      };
    }
    return { data: { ...posted, recorded: true } };
  }

  #checked(
    ledger: ReviewLedger,
    { edited }: PostingAttempt,
  ): Result<EditPrecondition | null, TargetEditedSincePosted | TargetReadError> {
    if (edited === null) {
      return { data: null };
    }
    const write = ledger.postedBodyWriteOf(edited.target);
    if (write === null) {
      return { data: EditPrecondition.Unchecked };
    }
    const { data, error } = edited.read();
    if (error) {
      return { error };
    }
    if (!ledger.isPostedBody({ body: data.body, write })) {
      return {
        error: new TargetEditedSincePosted({ currentBody: data.body, target: edited.target }),
      };
    }
    return { data: EditPrecondition.Verified };
  }

  #conversationCommentOf(
    options: PostCommentOptions,
    postedBody: string,
  ): Result<FeedbackCommentInput | null, TargetReadError> {
    const { data, error } = this.#options.client.getPullRequestFeedback(options);
    if (error) {
      return { error };
    }
    return {
      data:
        data.comments.findLast(
          ({ author, body }) => author === data.viewer && body === postedBody,
        ) ?? null,
    };
  }

  #landedDuplicate(
    ledger: ReviewLedger,
    { write }: PostingAttempt,
    { id }: FeedbackCommentInput,
  ): Result<PostedWrite, PostingRouteError> {
    const refused = { error: refusalErrorOf(RecordedWriteRefusal.Duplicate, write.payloadHash) };
    if (id === null) {
      return refused;
    }
    const recorded = write.saved(
      { data: ledger },
      { githubCommentId: id, state: WriteState.Posted },
    );
    if (recorded.error) {
      return { error: recorded.error };
    }
    return refused;
  }

  #locked(key: LedgerKey, attempt: PostingAttempt): Result<PostedWrite, PostingRouteError> {
    const locked = ReviewLedger.locked(key, this.#options.ledger, ledger =>
      this.#recorded(ledger, attempt),
    );
    if (locked.error instanceof LedgerUnreadable) {
      return this.#unrecorded(ReviewLedger.unreadable(key, this.#options.ledger), attempt);
    }
    return locked;
  }

  #post({
    body,
    confirmedAbsent,
    edited,
    landed,
    pullRequest,
    request,
    send,
    writeClass,
  }: PlannedWrite): Result<PostedWrite, PostingRouteError> {
    const { isCommand, postedBody } = OneOffWrite.of({ body, writeClass });
    const identified = this.#recorder.identified({
      body: postedBody,
      command:
        `gh api --method ${request.method} ${shellQuote(request.path)} ` +
        `-f ${shellQuote(`body=${postedBody}`)}`,
      event: null,
      pullRequest,
      writeClass,
    });
    if (identified.error) {
      return { error: identified.error };
    }
    const isEdit = writeClass === ReviewWriteClass.Edit;
    const { data }: Result<null | ReviewLedger, LedgerUnreadable> = isEdit
      ? ReviewLedger.recordingPayload({
          dependencies: this.#options.ledger,
          hash: identified.data.write.payloadHash,
          repository: identified.data.repository,
        })
      : { data: null };
    const attempt: PostingAttempt = {
      confirmedAbsent,
      edited,
      isCommand,
      landed,
      postedBody,
      send,
      write: identified.data.write,
    };
    return this.#locked(data?.key ?? identified.data.key, attempt);
  }

  #recorded(ledger: ReviewLedger, attempt: PostingAttempt): Result<PostedWrite, PostingRouteError> {
    if (!ledger.isWritable) {
      return this.#unrecorded(ledger, attempt);
    }
    if (attempt.isCommand) {
      return this.#sent(ledger, attempt);
    }
    const recordedState = ledger.writeStateOf(attempt.write.payloadHash);
    if (recordedState === null) {
      return this.#sentFirst(ledger, attempt);
    }
    const refusal = RecordedWriteRefusals[recordedState];
    switch (refusal) {
      case null:
        return this.#sent(ledger, attempt);
      case RecordedWriteRefusal.Duplicate:
        return this.#repeatedPosted(ledger, attempt);
      case RecordedWriteRefusal.Unknown:
        return this.#repeatedUnknown(ledger, attempt);
    }
  }

  #repeatedPosted(
    ledger: ReviewLedger,
    attempt: PostingAttempt,
  ): Result<PostedWrite, PostingRouteError> {
    const refused = {
      error: refusalErrorOf(RecordedWriteRefusal.Duplicate, attempt.write.payloadHash),
    };
    const write = ledger.record.writes.find(
      ({ payloadHash }) => payloadHash === attempt.write.payloadHash,
    );
    if (attempt.landed === null || write === undefined || write.githubCommentId === null) {
      return refused;
    }
    const { error } = attempt.landed.read(write.githubCommentId);
    if (!error) {
      return refused;
    }
    if (error instanceof GitHubRefusedError && error.isNotFound) {
      return this.#sent(ledger, attempt);
    }
    return { error };
  }

  #repeatedUnknown(
    ledger: ReviewLedger,
    attempt: PostingAttempt,
  ): Result<PostedWrite, PostingRouteError> {
    if (!attempt.confirmedAbsent) {
      return {
        error: refusalErrorOf(RecordedWriteRefusal.Unknown, attempt.write.payloadHash),
      };
    }
    if (attempt.landed === null) {
      return this.#sent(ledger, attempt);
    }
    const { data, error } = attempt.landed.commentOf(attempt.postedBody);
    if (error) {
      return { error };
    }
    if (
      data === null ||
      ledger.record.writes.some(
        ({ githubCommentId }) => githubCommentId !== null && githubCommentId === data.id,
      )
    ) {
      return this.#sent(ledger, attempt);
    }
    return this.#landedDuplicate(ledger, attempt, data);
  }

  #replyOf(
    { commentId, ...stateOptions }: PostReplyOptions,
    postedBody: string,
  ): Result<FeedbackCommentInput | null, TargetReadError> {
    const { data, error } = this.#options.client.getReviewState(stateOptions);
    if (error) {
      return { error };
    }
    const thread = data.threads.find(({ comments }) => comments.some(({ id }) => id === commentId));
    return {
      data:
        thread?.comments.findLast(
          ({ author, body }) => author === data.viewer && body === postedBody,
        ) ?? null,
    };
  }

  #sent(ledger: ReviewLedger, attempt: PostingAttempt): Result<PostedWrite, PostingRouteError> {
    const checked = this.#checked(ledger, attempt);
    if (checked.error) {
      return { error: checked.error };
    }
    const posting = attempt.write.saved(
      { data: ledger },
      { githubCommentId: null, state: WriteState.Posting },
    );
    if (posting.error instanceof LedgerUnreadable) {
      return this.#sentUnrecorded(attempt, {
        ledger: LedgerAvailability.Unreadable,
        precondition: checked.data,
      });
    }
    if (posting.error) {
      return { error: posting.error };
    }
    return this.#attempted(posting.data, attempt, {
      ledger: ledger.availability,
      precondition: checked.data,
    });
  }

  #sentFirst(
    ledger: ReviewLedger,
    attempt: PostingAttempt,
  ): Result<PostedWrite, PostingRouteError> {
    if (ledger.quarantinedPath !== null && PostingRoute.#awaitsConfirmation(attempt)) {
      return {
        error: new UnverifiableWriteError({
          payloadHash: attempt.write.payloadHash,
          quarantinedPath: ledger.quarantinedPath,
        }),
      };
    }
    return this.#sent(ledger, attempt);
  }

  #sentUnrecorded(
    attempt: PostingAttempt,
    outcome: PostingOutcome,
  ): Result<PostedWrite, UnpostedOutcome['error'] | UnverifiableWriteError> {
    if (PostingRoute.#awaitsConfirmation(attempt)) {
      return {
        error: new UnverifiableWriteError({
          availability: outcome.ledger,
          payloadHash: attempt.write.payloadHash,
        }),
      };
    }
    const { data, error } = attempt.send(attempt.postedBody);
    if (error) {
      return { error: unpostedOutcomeOf(error, attempt.write.payloadHash).error };
    }
    return {
      data: {
        ...outcome,
        comment: data,
        payloadHash: attempt.write.payloadHash,
        reason: { kind: UnrecordedWriteCause.LedgerReadOnly },
        recorded: false,
      },
    };
  }

  #unrecorded(
    ledger: ReviewLedger,
    attempt: PostingAttempt,
  ): Result<PostedWrite, UnpostedOutcome['error'] | UnverifiableWriteError> {
    return this.#sentUnrecorded(attempt, {
      ledger: ledger.availability,
      precondition: attempt.edited === null ? null : EditPrecondition.Unchecked,
    });
  }

  public static at(options: PostingRouteAtOptions): PostingRoute {
    return new PostingRoute(options);
  }

  public comment(address: PullRequestCommentAddress): PullRequestComment {
    return PullRequestComment.of(address, this.#options);
  }

  /**
   * Edits an issue comment and records the write.
   *
   * The options carry the pull request because GitHub's edit route does not name it.
   */
  public editIssueComment(
    options: PostingEditOptions & PostingRetryOptions,
  ): Result<PostedWrite, PostingRouteError> {
    return this.#post({
      ...options,
      edited: {
        read: () => this.#options.client.getIssueComment(options),
        target: { id: options.commentId, kind: ReviewWriteTargetKind.IssueComment },
      },
      landed: null,
      request: ReviewWriteRoute.of({
        endpoint: ReviewWriteEndpoint.IssueCommentEdit,
        owner: options.owner,
        parts: { id: options.commentId },
        repo: options.repo,
      }).request,
      send: postedBody => this.#options.client.editIssueComment({ ...options, body: postedBody }),
      writeClass: ReviewWriteClass.Edit,
    });
  }

  /**
   * Edits a review comment and records the write.
   *
   * The options carry the pull request because GitHub's edit route does not name it.
   */
  public editReviewComment(
    options: PostingEditOptions & PostingRetryOptions,
  ): Result<PostedWrite, PostingRouteError> {
    return this.#post({
      ...options,
      edited: {
        read: () => this.#options.client.getReviewComment(options),
        target: { id: options.commentId, kind: ReviewWriteTargetKind.Comment },
      },
      landed: null,
      request: ReviewWriteRoute.of({
        endpoint: ReviewWriteEndpoint.PullCommentEdit,
        owner: options.owner,
        parts: { id: options.commentId },
        repo: options.repo,
      }).request,
      send: postedBody => this.#options.client.editReviewComment({ ...options, body: postedBody }),
      writeClass: ReviewWriteClass.Edit,
    });
  }

  public postComment(
    options: PostCommentOptions & PostingRetryOptions,
  ): Result<PostedWrite, PostingRouteError> {
    return this.#post({
      ...options,
      edited: null,
      landed: {
        commentOf: postedBody => this.#conversationCommentOf(options, postedBody),
        read: commentId => this.#options.client.getIssueComment({ ...options, commentId }),
      },
      request: ReviewWriteRoute.of({
        endpoint: ReviewWriteEndpoint.IssueComment,
        owner: options.owner,
        parts: { number: options.pullRequest },
        repo: options.repo,
      }).request,
      send: postedBody => this.#options.client.postComment({ ...options, body: postedBody }),
      writeClass: ReviewWriteClass.Comment,
    });
  }

  public postReplies({ entries, ...shared }: PostRepliesOptions): PostedReplyBatch {
    const landed: PostedWrite[] = [];
    for (const entry of entries) {
      const { data, error } = this.postReply({ ...shared, ...entry });
      if (error) {
        return { failed: { entry, error }, landed };
      }
      landed.push(data);
    }
    return { failed: null, landed };
  }

  public postReply(
    options: PostingRetryOptions & PostReplyOptions,
  ): Result<PostedWrite, PostingRouteError> {
    return this.#post({
      ...options,
      edited: null,
      landed: {
        commentOf: postedBody => this.#replyOf(options, postedBody),
        read: commentId => this.#options.client.getReviewComment({ ...options, commentId }),
      },
      request: ReviewWriteRoute.of({
        endpoint: ReviewWriteEndpoint.PullCommentReply,
        owner: options.owner,
        parts: { id: options.commentId, number: options.pullRequest },
        repo: options.repo,
      }).request,
      send: postedBody => this.#options.client.postReply({ ...options, body: postedBody }),
      writeClass: ReviewWriteClass.Reply,
    });
  }
}
