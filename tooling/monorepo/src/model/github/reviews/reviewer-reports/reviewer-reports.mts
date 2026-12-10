import type { ReviewerLaunchQuery } from './types.mts';

import { ReviewProcedureEventRoles } from '../../../../config/pull-requests/review-procedure-events.mts';

/**
 * Answers whether review procedure records hold a reviewer launch for a pull request.
 */
export const hasReviewerLaunchFor = ({ pullRequest, records }: ReviewerLaunchQuery): boolean =>
  records.some(
    record =>
      ReviewProcedureEventRoles[record.event].launchesReviewer &&
      record.pullRequest === pullRequest,
  );
