export interface SparseCheckoutProblem {
  readonly kind: 'sparse';
  readonly message: string;
}

/**
 * Checks that the settings make no worktree a sparse checkout.
 *
 * The repository's tools read the disk as a full checkout holds it, so in a sparse worktree a
 * tracked file the checkout left off disk reads as missing: an index drops a project, a link check
 * reports a link broken, a document read throws. Each is found only by breaking, and the result is
 * a local answer CI contradicts, so the setting is refused rather than every tool taught about it.
 *
 * @param {null | readonly string[]} sparsePaths
 *   The directories `worktree.sparsePaths` lists, or null where the key is absent.
 *
 * @returns {SparseCheckoutProblem[]} One problem where any directory is listed; empty otherwise.
 */
export const sparseCheckoutProblems = (
  sparsePaths: null | readonly string[],
): SparseCheckoutProblem[] =>
  sparsePaths === null || sparsePaths.length === 0
    ? []
    : [
        {
          kind: 'sparse',
          message:
            `worktree.sparsePaths lists ${String(sparsePaths.length)} director(ies), so every ` +
            'worktree Claude Code creates checks out without the rest, and a tool reading the ' +
            'disk reports what it left off as missing. Delete the key.',
        },
      ];
