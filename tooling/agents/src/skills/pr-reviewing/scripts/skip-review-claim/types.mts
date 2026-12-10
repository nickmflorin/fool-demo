import type { RecordClaimSkippedOptions } from '@tooling/monorepo/model';

/**
 * Defines the parsed arguments of the skip-review-claim command line, as
 * {@link RecordClaimSkippedOptions}.
 */
export type SkipReviewClaimArguments = Omit<RecordClaimSkippedOptions, 'startedAt'>;

/**
 * Defines what the skip-review-claim command reaches outside its arguments.
 */
export interface SkipReviewClaimEnvironment {
  /**
   * The recorder of a skipped claim, which answers false where the session is unknown and nothing
   * was recorded.
   */
  readonly recordClaimSkipped: (options: SkipReviewClaimArguments) => boolean;
}
