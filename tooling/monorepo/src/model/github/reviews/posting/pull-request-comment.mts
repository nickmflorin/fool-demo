import type { Result } from '@tooling/lib/errors';

import type {
  CommentDeletionError,
  DeletedComment,
  PostingRouteAtOptions,
  PullRequestCommentAddress,
} from './types.mts';
import type { PostedCommentError } from '../../client/index.mts';

import {
  ReviewWriteGap,
  ReviewWriteTargetKind,
} from '../../../../config/pull-requests/review-write-classes.mts';
import { GitHubRepositorySegment } from '../../tool-calls/index.mts';
import { ledgerKeyOf, ReviewLedger } from '../ledger/index.mts';

import { UnidentifiedWriteError, UnrecordedCommentDeletionError } from './errors.mts';

/**
 * Owns the recorded delete of one inline comment, reply or conversation comment on a pull request,
 * which closes the ledger items that claim the comment.
 *
 * GitHub numbers issue comments and review comments in overlapping id ranges, so the address
 * carries the comment's kind as well as its id.
 */
export class PullRequestComment {
  readonly #address: PullRequestCommentAddress;
  readonly #options: PostingRouteAtOptions;

  private constructor(address: PullRequestCommentAddress, options: PostingRouteAtOptions) {
    this.#address = address;
    this.#options = options;
  }

  #deleted(ledger: ReviewLedger): Result<DeletedComment, CommentDeletionError> {
    const dropped = ledger.commentDeleted(this.#address.target);
    /* istanbul ignore next -- commentDeleted answers data for every target it is given, and returns
       a Result only because every ledger command does. Permanent until that type narrows. */
    if (dropped.error) {
      return { error: dropped.error };
    }
    const deleted = this.#sent();
    if (deleted.error) {
      return { error: deleted.error };
    }
    const saved = dropped.data.save();
    if (saved.error) {
      return {
        error: new UnrecordedCommentDeletionError({
          cause: saved.error,
          target: this.#address.target,
        }),
      };
    }
    return { data: { target: this.#address.target } };
  }

  #sent(): Result<null, PostedCommentError> {
    const options = {
      commentId: this.#address.target.id,
      owner: this.#address.owner,
      repo: this.#address.repo,
    };
    switch (this.#address.target.kind) {
      case ReviewWriteTargetKind.Comment:
        return this.#options.client.deleteReviewComment(options);
      case ReviewWriteTargetKind.IssueComment:
        return this.#options.client.deleteIssueComment(options);
    }
  }

  public static of(
    address: PullRequestCommentAddress,
    options: PostingRouteAtOptions,
  ): PullRequestComment {
    return new PullRequestComment(address, options);
  }

  /**
   * Deletes the comment on GitHub and closes, as deleted on GitHub, the ledger items that claimed
   * it.
   */
  public delete(): Result<DeletedComment, CommentDeletionError> {
    if (
      !GitHubRepositorySegment.test(this.#address.owner) ||
      !GitHubRepositorySegment.test(this.#address.repo)
    ) {
      return { error: new UnidentifiedWriteError({ gaps: [ReviewWriteGap.Repository] }) };
    }
    return ReviewLedger.lockedWritable(ledgerKeyOf(this.#address), this.#options.ledger, ledger =>
      this.#deleted(ledger),
    );
  }
}
