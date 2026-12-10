import type {
  BodyEditOutcome,
  BodyRowDuplicate,
  CommentRewriteOutcome,
  DeletedDuplicate,
  DeletionOutcome,
  DuplicateRepairCommentRoute,
  DuplicateRepairOptions,
  DuplicateRepairReport,
  DuplicateRepairRequest,
  DuplicateRepairReviewRoute,
  ReviewRewriteOutcome,
  RewrittenCommentDuplicate,
  RewrittenReviewDuplicate,
} from './types.mts';
import type { ReviewAddress } from '../posting/index.mts';

import { DuplicatePostKind } from '../../../../config/pull-requests/duplicate-posts.mts';
import { ReviewWriteTargetKind } from '../../../../config/pull-requests/review-write-classes.mts';

import { DuplicatePointer } from './duplicate-pointer.mts';
import { DuplicatePosts } from './duplicate-posts.mts';

/**
 * Applies {@link DuplicatePostFinding} findings to a pull request through a review route and a
 * comment route: it edits each affected review body once, deletes each repeated comment and
 * rewrites each repeated review, and each repeated inline comment or reply that later messages
 * follow, to a pointer at the copy kept. It takes its grouping of the findings from
 * {@link DuplicatePosts.planOf}.
 *
 * Rewriting a repeated review to a pointer also closes, as deleted on GitHub, the items the ledger
 * holds as carried in that review's body alone.
 *
 * A failed repair never stops the others.
 */
export class DuplicateRepair {
  readonly #commentRoute: DuplicateRepairCommentRoute;
  readonly #reviewRoute: DuplicateRepairReviewRoute;

  private constructor({ commentRoute, reviewRoute }: DuplicateRepairOptions) {
    this.#commentRoute = commentRoute;
    this.#reviewRoute = reviewRoute;
  }

  static #targetKindOf(
    kind: DeletedDuplicate['kind'],
  ): typeof ReviewWriteTargetKind.Comment | typeof ReviewWriteTargetKind.IssueComment {
    switch (kind) {
      case DuplicatePostKind.ConversationComment:
        return ReviewWriteTargetKind.IssueComment;
      case DuplicatePostKind.InlineComment:
      case DuplicatePostKind.Reply:
        return ReviewWriteTargetKind.Comment;
    }
  }

  #bodyEdited(address: ReviewAddress, rows: readonly BodyRowDuplicate[]): BodyEditOutcome {
    const itemIds = rows.map(({ repeated }) => repeated.itemId);
    return {
      itemIds,
      result: this.#reviewRoute.review(address).body.without(itemIds),
      reviewId: address.reviewId,
      rows,
    };
  }

  #commentRewritten(
    repository: Pick<DuplicateRepairRequest, 'owner' | 'pullRequest' | 'repo'>,
    finding: RewrittenCommentDuplicate,
  ): CommentRewriteOutcome {
    return {
      finding,
      result: this.#commentRoute.editReviewComment({
        ...repository,
        body: DuplicatePointer.of({ finding, ...repository }).text,
        commentId: finding.repeated.commentId,
        confirmedAbsent: false,
      }),
    };
  }

  #deleted(
    repository: Pick<DuplicateRepairRequest, 'owner' | 'pullRequest' | 'repo'>,
    finding: DeletedDuplicate,
  ): DeletionOutcome {
    return {
      finding,
      result: this.#commentRoute
        .comment({
          ...repository,
          target: {
            id: finding.repeated.commentId,
            kind: DuplicateRepair.#targetKindOf(finding.kind),
          },
        })
        .delete(),
    };
  }

  #reviewRewritten(
    repository: Pick<DuplicateRepairRequest, 'owner' | 'pullRequest' | 'repo'>,
    finding: RewrittenReviewDuplicate,
  ): ReviewRewriteOutcome {
    return {
      finding,
      result: this.#reviewRoute
        .review({ ...repository, reviewId: finding.repeated.reviewId })
        .body.replace(DuplicatePointer.of({ finding, ...repository }).text),
    };
  }

  public static of(options: DuplicateRepairOptions): DuplicateRepair {
    return new DuplicateRepair(options);
  }

  public repair({ findings, ...repository }: DuplicateRepairRequest): DuplicateRepairReport {
    const plan = DuplicatePosts.planOf(findings);
    return {
      bodyEdits: [...plan.bodyRowsByReview].map(([reviewId, rows]) =>
        this.#bodyEdited({ ...repository, reviewId }, rows),
      ),
      commentRewrites: plan.commentRewrites.map(finding =>
        this.#commentRewritten(repository, finding),
      ),
      deletions: plan.deletions.map(finding => this.#deleted(repository, finding)),
      reviewRewrites: plan.reviewRewrites.map(finding =>
        this.#reviewRewritten(repository, finding),
      ),
    };
  }
}
