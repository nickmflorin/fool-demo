import { CheckFamily } from '@tooling/monorepo/config/local-verifying';

import type { ChangeReach } from './change-content.mts';

/**
 * Defines the workspace check families whose pass is judged change by change rather than by
 * fingerprint alone.
 */
export const RevalidatedFamilies = [CheckFamily.Test, CheckFamily.Typecheck] as const;

export type RevalidatedFamily = (typeof RevalidatedFamilies)[number];

/**
 * Defines one path that changed since a workspace check passed, as the check sees it.
 */
export interface ChangeSincePass {
  /**
   * Whether the path is gone now, which no import graph can be asked about.
   */
  readonly isDeleted: boolean;
  readonly isOwnedByCheckedWorkspace: boolean;
  /**
   * Whether the path is one of the root inputs every workspace check reads.
   */
  readonly isRootInput: boolean;
  /**
   * Whether the path is a module every test runner config imports.
   */
  readonly isSuiteInput: boolean;
  /**
   * Whether the workspace holding the path is consumed through a build output rather than its
   * sources.
   */
  readonly ownerIsCompiled: boolean;
  /**
   * Whether the workspace holding the path is the checked workspace or one it depends on.
   */
  readonly ownerIsInClosure: boolean;
  readonly reach: ChangeReach;
  /**
   * The check of whether the checked workspace's sources reach the path through their imports,
   * called only where nothing cheaper has decided.
   */
  readonly reachesPath: () => boolean;
}

/**
 * Answers whether a passing typecheck or suite still holds after one change.
 */
export const keepsPass = (family: RevalidatedFamily, change: ChangeSincePass): boolean => {
  if (change.isRootInput || (family === CheckFamily.Test && change.isSuiteInput)) {
    return false;
  }
  if (!change.ownerIsInClosure || change.reach === 'none') {
    return true;
  }
  if (change.isOwnedByCheckedWorkspace) {
    return false;
  }
  if (family === CheckFamily.Typecheck ? change.reach !== 'full' : change.reach === 'owner-only') {
    return true;
  }
  if (change.ownerIsCompiled || change.isDeleted) {
    return false;
  }
  return !change.reachesPath();
};
