import { differingPaths, treeEntriesOf } from './tree.mts';

/**
 * Defines the two refs whose trees a verification compares, and the paths allowed to differ.
 */
export interface VerifyArgs {
  /**
   * The paths the split changed on purpose, which a difference may name.
   */
  readonly allowed: readonly string[];
  readonly cwd: string;
  /**
   * The ref the split was cut from.
   */
  readonly source: string;
  /**
   * The ref at the top of the split branches.
   */
  readonly tip: string;
}

export interface Verification {
  readonly differing: readonly string[];
  /**
   * The differing paths no allowance covers, which are paths the split lost, duplicated or changed.
   */
  readonly unexpected: readonly string[];
}

/**
 * Compares the tree at the top of a stack of split branches with the tree they were cut from.
 *
 * A stack that lost nothing and added nothing reproduces the source tree byte for byte, apart from
 * the paths the split changed on purpose.
 */
export const verifySplit = ({ allowed, cwd, source, tip }: VerifyArgs): Verification => {
  const differing = differingPaths(
    treeEntriesOf({ cwd, ref: source }),
    treeEntriesOf({ cwd, ref: tip }),
  );
  const covered = new Set(allowed);
  return { differing, unexpected: differing.filter(path => !covered.has(path)) };
};
