import type { IGitClient } from '@tooling/github/client';
import type { GitHubRepository } from '@tooling/monorepo/model';
import type { ReviewLedgerDependencies } from '@tooling/monorepo/model/github/reviews/ledger';

/**
 * Defines the clear-ledger-quarantine command line, as
 * {@link parseClearLedgerQuarantineArguments} parses it.
 */
export interface ClearLedgerQuarantineArguments {
  readonly pullRequest: number;
  readonly repository: GitHubRepository | null;
}

/**
 * Defines what the clear-ledger-quarantine command runs against: the checkout's origin remote and
 * the review ledger.
 */
export interface ClearLedgerQuarantineEnvironment {
  readonly git: Pick<IGitClient, 'getOriginUrl'>;
  readonly ledger: ReviewLedgerDependencies;
}
