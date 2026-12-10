import type { WriteTarget } from '../../reviews/types.mts';

import {
  DefaultReviewCommentSide,
  ReviewWriteGap,
  ReviewWriteTargetKind,
} from '../../../../config/pull-requests/review-write-classes.mts';

export interface AnchorFields {
  readonly line: null | number;
  readonly path: null | string;
  readonly reviewId?: string;
  readonly side: null | string;
  readonly startLine?: number;
  readonly startSide?: string;
  readonly subjectType?: string;
}

/**
 * Defines what a thread target carries beside the id of its thread.
 */
export interface ThreadTargetOptions {
  readonly reviewId?: string;
}

export interface PullRequestSelection {
  readonly gaps: readonly ReviewWriteGap[];
  readonly numberMayBeIssue: boolean;
  readonly owner: null | string;
  readonly pullRequest: null | number;
  readonly pullRequestNodeId: null | string;
  readonly repo: null | string;
}

const IntegerText = /^\d+$/;

const PlaceholderStart = /^[{$]/;

const VariableStart = '$';

export const NoTarget = { kind: ReviewWriteTargetKind.None } as const satisfies WriteTarget;

export const PendingReviewTarget = {
  id: null,
  kind: ReviewWriteTargetKind.Review,
} as const satisfies WriteTarget;

export const integerOf = (value: unknown): null | number => {
  if (typeof value === 'number') {
    return Number.isInteger(value) ? value : null;
  }
  return typeof value === 'string' && IntegerText.test(value) ? Number(value) : null;
};

export const segmentOf = (value: string | undefined): null | string =>
  value === undefined || PlaceholderStart.test(value) ? null : value;

export const groupOf = (match: null | RegExpExecArray, name: string): string | undefined =>
  match?.groups?.[name];

/**
 * Reports whether a value is a variable the call never resolved.
 *
 * A `$name` left in a call is a shell or GraphQL variable, so the call does not name the value.
 */
export const isUnresolvedVariable = (value: null | string | undefined): boolean =>
  value?.startsWith(VariableStart) === true;

export const resolvedOf = (value: null | string): null | string =>
  isUnresolvedVariable(value) ? null : value;

const ExpectedTargetGaps = {
  [ReviewWriteTargetKind.Anchor]: [],
  [ReviewWriteTargetKind.Comment]: [],
  [ReviewWriteTargetKind.IssueComment]: [],
  [ReviewWriteTargetKind.Node]: [],
  [ReviewWriteTargetKind.None]: [ReviewWriteGap.Target],
  [ReviewWriteTargetKind.Review]: [],
  [ReviewWriteTargetKind.Thread]: [],
} as const satisfies Record<ReviewWriteTargetKind, readonly ReviewWriteGap[]>;

/**
 * Resolves the gaps a write's resolved target implies.
 */
export const expectedTargetGapsOf = (target: WriteTarget) => ExpectedTargetGaps[target.kind];

export const commentTargetOf = (id: null | number): WriteTarget =>
  id === null ? NoTarget : { id, kind: ReviewWriteTargetKind.Comment };

export const issueCommentTargetOf = (id: null | number): WriteTarget =>
  id === null ? NoTarget : { id, kind: ReviewWriteTargetKind.IssueComment };

export const nodeTargetOf = (id: null | string): WriteTarget =>
  id === null || id === '' ? NoTarget : { id, kind: ReviewWriteTargetKind.Node };

export const threadTargetOf = (
  id: null | string,
  carried: ThreadTargetOptions = {},
): WriteTarget =>
  id === null || id === '' ? NoTarget : { ...carried, id, kind: ReviewWriteTargetKind.Thread };

export const anchorTargetOf = ({ path, side, ...carried }: AnchorFields): WriteTarget =>
  path === null
    ? NoTarget
    : {
        ...carried,
        kind: ReviewWriteTargetKind.Anchor,
        path,
        side: side ?? DefaultReviewCommentSide,
      };
