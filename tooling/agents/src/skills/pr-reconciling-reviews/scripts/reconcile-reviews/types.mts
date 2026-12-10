import type { GitHubRepository } from '@tooling/monorepo/model';

import type { OriginReadingSubmissionDependencies } from '../../../pr-submitting-review/command-options.mts';

/**
 * Defines the options the reconcile-reviews command was given, where null stands for a flag that
 * was not given.
 */
export interface ReconcileReviewsArguments {
  readonly limit: null | number;
  readonly pullRequests: readonly number[];
  readonly repository: GitHubRepository | null;
  readonly staleAfterHours: null | number;
}

/**
 * Defines the part of the review submission dependencies the reconcile-reviews command uses.
 */
export interface ReconcileReviewsEnvironment {
  readonly dependencies: Pick<OriginReadingSubmissionDependencies, 'git' | 'github' | 'ledger'>;
}
