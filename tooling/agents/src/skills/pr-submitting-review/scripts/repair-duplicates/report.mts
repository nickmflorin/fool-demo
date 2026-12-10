import {
  DuplicatePostBodyRowSource,
  DuplicatePostKind,
} from '@tooling/monorepo/config/pull-requests/duplicate-posts';
import type {
  BodyEditOutcome,
  BodyRowDuplicate,
  CommentRewriteOutcome,
  DeletionOutcome,
  DuplicatePostFinding,
  ReviewRewriteOutcome,
} from '@tooling/monorepo/model';
import { DuplicatePosts } from '@tooling/monorepo/model';

import type { RepairDuplicatesReportOptions } from './types.mts';

const BodyRowKeptLabels = {
  [DuplicatePostBodyRowSource.Body]: 'earlier',
  [DuplicatePostBodyRowSource.Ledger]: 'ledger-named',
} as const satisfies Record<DuplicatePostBodyRowSource, string>;

const keptOf = (finding: DuplicatePostFinding): string => {
  switch (finding.kind) {
    case DuplicatePostKind.BodyRow:
      return `${finding.kept.itemId}, ${BodyRowKeptLabels[finding.source]}`;
    case DuplicatePostKind.ConversationComment:
    case DuplicatePostKind.InlineComment:
    case DuplicatePostKind.Reply:
      return `${finding.kept.commentId}`;
    case DuplicatePostKind.Review:
      return `${finding.kept.reviewId}`;
  }
};

const keptSuffixOf = (findings: readonly DuplicatePostFinding[]): string =>
  findings.length === 0
    ? ''
    : ` (${[...new Set(findings.map(finding => `kept ${keptOf(finding)}`))].join('; ')})`;

const itemsOf = (rows: readonly BodyRowDuplicate[]): string =>
  rows.map(({ repeated, source }) => `${repeated.itemId} (${source})`).join(', ');

const bodyEditLineOf = ({ itemIds, result, reviewId, rows }: BodyEditOutcome): string => {
  const kept = keptSuffixOf(rows);
  if (result.error !== undefined) {
    return (
      `failed to edit review ${reviewId}, removing ${itemsOf(rows)}: ` +
      `${result.error.message}${kept}`
    );
  }
  if (!result.data.isChanged) {
    return `unchanged review ${reviewId}, ${itemIds.join(', ')} already absent${kept}`;
  }
  return `edited review ${reviewId}, removed ${itemsOf(rows)}${kept}`;
};

const deletionLineOf = ({ finding, result }: DeletionOutcome): string => {
  const kept = keptSuffixOf([finding]);
  if (result.error !== undefined) {
    return `failed to delete ${DuplicatePosts.subjectOf(finding)}: ${result.error.message}${kept}`;
  }
  return `deleted ${DuplicatePosts.subjectOf(finding)}${kept}`;
};

const rewriteLineOf = ({
  finding,
  result,
}: CommentRewriteOutcome | ReviewRewriteOutcome): string => {
  const subject = DuplicatePosts.subjectOf(finding);
  const kept = keptSuffixOf([finding]);
  if (result.error !== undefined) {
    return `failed to rewrite ${subject}: ${result.error.message}${kept}`;
  }
  return `rewrote ${subject} as a pointer${kept}`;
};

/**
 * Builds the lines the command prints from the report's outcomes, one for each body edit, deletion,
 * review rewrite and comment rewrite, each ending with the copy kept, or a single `no duplicates`
 * line where the report holds none.
 */
export const reportLinesOf = ({ report }: RepairDuplicatesReportOptions): string[] => {
  const lines = [
    ...report.bodyEdits.map(bodyEditLineOf),
    ...report.deletions.map(deletionLineOf),
    ...report.reviewRewrites.map(rewriteLineOf),
    ...report.commentRewrites.map(rewriteLineOf),
  ];
  return lines.length === 0 ? ['no duplicates'] : lines;
};

/**
 * Builds the lines `--dry-run` prints from the plan {@link DuplicatePosts.planOf} makes of the
 * findings, one for each review body edit, deletion, review rewrite and comment rewrite the repair
 * would make, in that order, each ending with the copy kept, or a single `no duplicates` line where
 * there are none.
 */
export const dryRunLinesOf = (findings: readonly DuplicatePostFinding[]): string[] => {
  const { bodyRowsByReview, commentRewrites, deletions, reviewRewrites } =
    DuplicatePosts.planOf(findings);
  const lines = [
    ...[...bodyRowsByReview].map(
      ([reviewId, rows]) =>
        `would edit review ${reviewId}, removing ${itemsOf(rows)}` + keptSuffixOf(rows),
    ),
    ...deletions.map(
      finding => `would delete ${DuplicatePosts.subjectOf(finding)}` + keptSuffixOf([finding]),
    ),
    ...[...reviewRewrites, ...commentRewrites].map(
      finding =>
        `would rewrite ${DuplicatePosts.subjectOf(finding)} as a pointer` + keptSuffixOf([finding]),
    ),
  ];
  return lines.length === 0 ? ['no duplicates'] : lines;
};
