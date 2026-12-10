import type { LedgerKey, LedgerKeySource } from './types/index.mts';

/**
 * Names a review ledger by its pull request, in the form GitHub writes a cross-reference.
 */
export const ledgerNameOf = ({ owner, pullRequest, repository }: LedgerKey): string =>
  `${owner}/${repository}#${pullRequest}`;

/**
 * Builds the key of a pull request's review ledger from its address as a GitHub request names it.
 *
 * GitHub's API names the repository `repo`, while the ledger key names it `repository`.
 */
export const ledgerKeyOf = ({ owner, pullRequest, repo }: LedgerKeySource): LedgerKey => ({
  owner,
  pullRequest,
  repository: repo,
});
