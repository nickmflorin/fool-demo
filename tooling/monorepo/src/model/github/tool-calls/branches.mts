/**
 * Defines the name standing for a write GitHub sends to the repository's default branch.
 *
 * Git forbids `:` in a ref name, so the value can never collide with a real branch.
 */
export const DefaultBranch = ':default-branch';

const BranchRefPrefixPattern = /^(?:refs\/)?heads\//;

/**
 * Resolves the branch a GitHub write names, without its `refs/heads/` or `heads/` prefix, or
 * {@link DefaultBranch} where the value is missing, empty or a `$` variable, since a branch that
 * cannot be resolved is assumed to be the default one.
 */
export const writtenBranchOf = (value: string | undefined): string =>
  value === undefined || value === '' || value.startsWith('$')
    ? DefaultBranch
    : value.replace(BranchRefPrefixPattern, '');
