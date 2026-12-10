import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { SubmissionRead } from './constants.mts';
import type { DuplicatesReport } from './types.mts';
import type {
  LedgerBusy,
  LedgerConflict,
  LedgerLockNotHeld,
  LedgerReadOnly,
  LedgerUnreadable,
} from '../ledger/index.mts';

/**
 * Defines the pull request a submission could not read, and the read that failed.
 */
export interface SubmissionReadErrorConfig extends ToolingErrorConfig {
  readonly pullRequest: number;
  readonly read: SubmissionRead;
}

/**
 * An extension of {@link ToolingError} that reports a review not submitted, because one of the
 * pull request's reads failed before the review was posted.
 */
export class SubmissionReadError extends ToolingError<SubmissionReadErrorConfig> {
  public get read(): SubmissionRead {
    return this.config.read;
  }

  protected describe(): string {
    return (
      `The review was not submitted, because the ${this.config.read} of pull request ` +
      `#${this.config.pullRequest} could not be read.`
    );
  }
}

/**
 * Defines the review GitHub accepted, the failure that kept the ledger from adopting it, and the
 * duplicates repaired before that failure.
 */
export interface UnreconciledReviewErrorConfig extends ToolingErrorConfig {
  readonly cause:
    | LedgerBusy
    | LedgerConflict
    | LedgerLockNotHeld
    | LedgerReadOnly
    | LedgerUnreadable
    | SubmissionReadError;
  readonly duplicates?: DuplicatesReport;
  readonly reviewId: number;
}

/**
 * An extension of {@link ToolingError} that reports a review GitHub accepted and the ledger could
 * not adopt afterwards, with the duplicates repaired before that failure.
 *
 * GitHub already holds the review, so a caller must not retry the submission or report the review
 * as not submitted.
 */
export class UnreconciledReviewError extends ToolingError<UnreconciledReviewErrorConfig> {
  public get duplicates(): DuplicatesReport | undefined {
    return this.config.duplicates;
  }

  public get reviewId(): number {
    return this.config.reviewId;
  }

  protected describe(): string {
    return (
      `GitHub accepted review ${this.config.reviewId}, and the ledger could not adopt it ` +
      `afterwards: ${
        this.config.cause instanceof SubmissionReadError
          ? `the ${this.config.cause.read} could not be read again`
          : this.config.cause.message
      }`
    );
  }
}
