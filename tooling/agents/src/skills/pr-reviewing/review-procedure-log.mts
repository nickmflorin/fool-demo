import { hookStateDir } from '@tooling/lib/claude-hooks';
import { ReviewProcedureLog } from '@tooling/monorepo/model';

/**
 * Opens a session's review procedure log in the hooks' state directory.
 */
export const reviewProcedureLogOf = (sessionId: string): ReviewProcedureLog =>
  ReviewProcedureLog.at(
    hookStateDir('claude-review-procedure', process.env.REVIEW_PROCEDURE_STATE_DIR),
    { sessionId },
  );

/**
 * Reports whether a session has a review in progress, false where the session is unknown.
 */
export const isReviewInProgress = (sessionId: string | undefined): boolean =>
  sessionId !== undefined && reviewProcedureLogOf(sessionId).isReviewInProgress();
