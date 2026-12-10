import type {
  DuplicatesReport,
  PostedDuplicatesOptions,
  ReviewSubmissionDependencies,
  ScopedFindings,
} from './types.mts';
import type {
  BodyEditOutcome,
  CommentRewriteOutcome,
  DeletionOutcome,
  DuplicatePostFinding,
  DuplicateRepairReport,
  ReviewRewriteOutcome,
} from '../duplicates/index.mts';

import {
  DuplicatePostBodyRowSource,
  DuplicatePostKind,
} from '../../../../config/pull-requests/duplicate-posts.mts';
import { DuplicatePosts, DuplicateRepair } from '../duplicates/index.mts';
import { ledgerKeyOf, ReviewLedger } from '../ledger/index.mts';
import { PostingRoute, ReviewPostingRoute } from '../posting/index.mts';

import { UnsetReportFields } from './constants.mts';

/**
 * Repairs the duplicate posts that concern one just-posted review: the rows its body repeats, the
 * inline comments it holds and the review itself where it repeats an earlier one.
 *
 * It reports without repairing the duplicates elsewhere on the pull request that repeat a comment
 * of the review or the review itself.
 */
export class PostedDuplicates {
  readonly #dependencies: ReviewSubmissionDependencies;

  private constructor(dependencies: ReviewSubmissionDependencies) {
    this.#dependencies = dependencies;
  }

  static #bodyEditReportOf(
    { itemIds, result, reviewId }: BodyEditOutcome,
    keptByRow: ReadonlyMap<string, string>,
  ): DuplicatesReport {
    const keptOf = (itemId: string): string =>
      [keptByRow.get(PostedDuplicates.#bodyRowKeyOf(reviewId, itemId))].join('');

    if (result.error) {
      return {
        repaired: [],
        reported: [
          `failed to edit review ${reviewId}, removing ${itemIds.join(', ')}: ` +
            `${result.error.message} (kept ${itemIds.map(keptOf).join('; kept ')})`,
        ],
      };
    }
    return {
      repaired: itemIds.map(
        itemId =>
          `${DuplicatePostKind.BodyRow} ${itemId} of review ${reviewId} (kept ${keptOf(itemId)})`,
      ),
      reported: [],
    };
  }

  static #bodyRowKeptLabelOf(source: DuplicatePostBodyRowSource): 'earlier' | 'ledger-named' {
    switch (source) {
      case DuplicatePostBodyRowSource.Body:
        return 'earlier';
      case DuplicatePostBodyRowSource.Ledger:
        return 'ledger-named';
    }
  }

  static #bodyRowKeyOf(reviewId: number, itemId: string): string {
    return `${reviewId}:${itemId}`;
  }

  static #deletionReportOf({ finding, result }: DeletionOutcome): DuplicatesReport {
    const subject =
      `${finding.kind} ${finding.repeated.commentId} ` +
      `(kept ${PostedDuplicates.#keptOf(finding)})`;
    if (result.error) {
      return { repaired: [], reported: [`failed to delete ${subject}: ${result.error.message}`] };
    }
    return { repaired: [subject], reported: [] };
  }

  static #keptByRowOf(findings: readonly DuplicatePostFinding[]): Map<string, string> {
    return new Map(
      findings.flatMap(finding => {
        switch (finding.kind) {
          case DuplicatePostKind.BodyRow:
            return [
              [
                PostedDuplicates.#bodyRowKeyOf(finding.repeated.reviewId, finding.repeated.itemId),
                PostedDuplicates.#keptOf(finding),
              ] as const,
            ];
          /* istanbul ignore next -- repairedIn reads no conversation comment and scopes every
             reply out, so none reaches here. Permanent: the label keeps the switch exhaustive. */
          case DuplicatePostKind.ConversationComment:
          case DuplicatePostKind.InlineComment:
          /* istanbul ignore next -- the same: scopeOf drops every reply. */
          case DuplicatePostKind.Reply:
          case DuplicatePostKind.Review:
            return [];
        }
      }),
    );
  }

  static #keptOf(finding: DuplicatePostFinding): string {
    switch (finding.kind) {
      case DuplicatePostKind.BodyRow:
        return `${finding.kept.itemId}, ${PostedDuplicates.#bodyRowKeptLabelOf(finding.source)}`;
      /* istanbul ignore next -- no conversation comment is read, so none reaches a report. */
      case DuplicatePostKind.ConversationComment:
      case DuplicatePostKind.InlineComment:
      /* istanbul ignore next -- scopeOf drops every reply before a report names it. */
      case DuplicatePostKind.Reply:
        return `${finding.kept.commentId}`;
      case DuplicatePostKind.Review:
        return `${finding.kept.reviewId}`;
    }
  }

  static #outcomeOf(
    { bodyEdits, commentRewrites, deletions, reviewRewrites }: DuplicateRepairReport,
    { findings, touching }: ScopedFindings,
  ): DuplicatesReport {
    const keptByRow = PostedDuplicates.#keptByRowOf(findings);
    return [
      ...bodyEdits.map(outcome => PostedDuplicates.#bodyEditReportOf(outcome, keptByRow)),
      ...deletions.map(outcome => PostedDuplicates.#deletionReportOf(outcome)),
      ...commentRewrites.map(outcome => PostedDuplicates.#rewriteReportOf(outcome)),
      ...reviewRewrites.map(outcome => PostedDuplicates.#rewriteReportOf(outcome)),
      { repaired: [], reported: touching },
    ].reduce<DuplicatesReport>(
      (total, part) => ({
        repaired: [...total.repaired, ...part.repaired],
        reported: [...total.reported, ...part.reported],
      }),
      UnsetReportFields.duplicates,
    );
  }

  static #repeatedIdOf(finding: (CommentRewriteOutcome | ReviewRewriteOutcome)['finding']): number {
    switch (finding.kind) {
      case DuplicatePostKind.InlineComment:
      case DuplicatePostKind.Reply:
        return finding.repeated.commentId;
      case DuplicatePostKind.Review:
        return finding.repeated.reviewId;
    }
  }

  static #rewriteReportOf({
    finding,
    result,
  }: CommentRewriteOutcome | ReviewRewriteOutcome): DuplicatesReport {
    const subject =
      `${finding.kind} ${PostedDuplicates.#repeatedIdOf(finding)} ` +
      `(kept ${PostedDuplicates.#keptOf(finding)})`;
    if (result.error) {
      return { repaired: [], reported: [`failed to rewrite ${subject}: ${result.error.message}`] };
    }
    return { repaired: [`rewrote ${subject} as a pointer`], reported: [] };
  }

  static #scopeOf(
    findings: readonly DuplicatePostFinding[],
    { reading, reviewId }: Pick<PostedDuplicatesOptions, 'reading' | 'reviewId'>,
  ): ScopedFindings {
    const commentIds = new Set(
      reading.viewerReviews.find(({ id }) => id === reviewId)?.comments.map(({ id }) => id),
    );
    return findings.reduce<ScopedFindings>(
      (scoped, finding) => {
        switch (finding.kind) {
          case DuplicatePostKind.BodyRow:
            return finding.repeated.reviewId === reviewId
              ? { ...scoped, findings: [...scoped.findings, finding] }
              : scoped;
          /* istanbul ignore next -- repairedIn reads no conversation comment. */
          case DuplicatePostKind.ConversationComment:
          case DuplicatePostKind.Reply:
            return scoped;
          case DuplicatePostKind.InlineComment:
            if (commentIds.has(finding.repeated.commentId)) {
              return { ...scoped, findings: [...scoped.findings, finding] };
            }
            return commentIds.has(finding.kept.commentId)
              ? {
                  ...scoped,
                  touching: [
                    ...scoped.touching,
                    `${finding.kind} ${finding.repeated.commentId}: ` +
                      'repeats a comment of the review just posted ' +
                      `(kept ${PostedDuplicates.#keptOf(finding)})`,
                  ],
                }
              : scoped;
          case DuplicatePostKind.Review:
            if (finding.repeated.reviewId === reviewId) {
              return { ...scoped, findings: [...scoped.findings, finding] };
            }
            return finding.kept.reviewId === reviewId
              ? {
                  ...scoped,
                  touching: [
                    ...scoped.touching,
                    `${finding.kind} ${finding.repeated.reviewId}: ` +
                      'repeats the review just posted ' +
                      `(kept ${PostedDuplicates.#keptOf(finding)})`,
                  ],
                }
              : scoped;
        }
      },
      { findings: [], touching: [] },
    );
  }

  public static at(dependencies: ReviewSubmissionDependencies): PostedDuplicates {
    return new PostedDuplicates(dependencies);
  }

  /**
   * Repairs the duplicate posts that concern the just-posted review, and returns the report of what
   * it repaired and what it could only report.
   */
  public repairedIn({ reading, request, reviewId }: PostedDuplicatesOptions): DuplicatesReport {
    const ledger = ReviewLedger.read(ledgerKeyOf(request), this.#dependencies.ledger);
    if (ledger.error) {
      return { repaired: [], reported: [`ledger read failed: ${ledger.error.message}`] };
    }
    const scoped = PostedDuplicates.#scopeOf(
      DuplicatePosts.of({
        conversationComments: [],
        ledger: ledger.data,
        reviews: reading.viewerReviews,
        threads: reading.threads,
        viewer: reading.viewer,
      }).findings,
      { reading, reviewId },
    );
    if (scoped.findings.length === 0) {
      return { ...UnsetReportFields.duplicates, reported: scoped.touching };
    }
    const routeOptions = {
      client: this.#dependencies.github,
      cwd: this.#dependencies.cwd,
      ledger: this.#dependencies.ledger,
    };
    return PostedDuplicates.#outcomeOf(
      DuplicateRepair.of({
        commentRoute: PostingRoute.at(routeOptions),
        reviewRoute: ReviewPostingRoute.at(routeOptions),
      }).repair({
        findings: scoped.findings,
        owner: request.owner,
        pullRequest: request.pullRequest,
        repo: request.repo,
      }),
      scoped,
    );
  }
}
