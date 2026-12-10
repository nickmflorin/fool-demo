import { Paths } from '@tooling/monorepo/config/paths';

import { gitOrNull } from '../../../git/index.mts';
import { Checkout } from '../../checkout.mts';
import { mainCheckoutOf } from '../../roots.mts';

const branchOf = (directory: string): null | string =>
  Checkout.containing(directory)?.branch ?? null;

const branchLabelOf = (root: string): string => {
  const branch = branchOf(root);
  return branch === null ? 'a detached HEAD' : `branch ${branch}`;
};

/**
 * Composes the report for a main checkout behind `origin/main` with skill changes among the commits
 * it is missing.
 *
 * @param {string} root The checkout the session is working in.
 *
 * @returns {null | string}
 *   The report, or null where git cannot answer, the source is current, or no missing commit
 *   touches a skill.
 */
export const skillSourceBranchNotice = (root: string): null | string => {
  const main = mainCheckoutOf(root) ?? root;
  const counted = gitOrNull(['rev-list', '--count', 'HEAD..origin/main'], { cwd: main });
  const behind = counted === null ? Number.NaN : Number(counted.trim());
  if (!Number.isInteger(behind) || behind === 0) {
    return null;
  }
  const drifted = gitOrNull(
    ['diff', '--name-only', 'HEAD', 'origin/main', '--', Paths.skills.path],
    { cwd: main },
  );
  if (drifted === null || drifted.trim() === '') {
    return null;
  }
  const commits = `${String(behind)} commit${behind === 1 ? '' : 's'}`;
  const remedy =
    branchOf(main) === 'main'
      ? 'Pull that checkout.'
      : 'Merge main into its branch, or return that checkout to main.';
  return `The main checkout is ${commits} behind origin/main, with skill changes among the commits
it is missing: ${main}, on ${branchLabelOf(main)}.

A session launched in that checkout loads its skills, and can keep them after moving into a
worktree, so a skill superseded on main can go on being followed until that checkout moves. The
count is read
from the local origin/main, with no fetch, so it is as of the last one. ${remedy}`;
};
