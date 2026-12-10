/**
 * Defines which pull request a review ledger belongs to.
 */
export interface LedgerKey {
  readonly owner: string;
  readonly pullRequest: number;
  readonly repository: string;
}

/**
 * Describes a pull request's address as GitHub's API names it, with the repository as `repo`
 * rather than the `repository` a {@link LedgerKey} carries.
 */
export interface LedgerKeySource {
  readonly owner: string;
  readonly pullRequest: number;
  readonly repo: string;
}
