import type { OptionalRead, TargetRead } from './types.mts';

import { ReviewWriteGap } from '../../../../config/pull-requests/review-write-classes.mts';

import { PendingReviewTarget } from './shared.mts';

/**
 * Defines the reading of a review write that names no review, which aims at the viewer's pending
 * review and so needs the call to name its pull request.
 */
export const PendingReviewRead: TargetRead = {
  gaps: [],
  isPullRequestRequired: true,
  target: PendingReviewTarget,
};

/**
 * Defines the reading of an optional argument the call leaves out, which leaves no gap.
 */
export const UnnamedRead = { gaps: [], value: undefined } as const satisfies OptionalRead<never>;

/**
 * Defines the reading of an optional argument the call names with a value that cannot be read,
 * which leaves the write's target unknown.
 */
export const UnreadRead = {
  gaps: [ReviewWriteGap.Target],
  value: undefined,
} as const satisfies OptionalRead<never>;
