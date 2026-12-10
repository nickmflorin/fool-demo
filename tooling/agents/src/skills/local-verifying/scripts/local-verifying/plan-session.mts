import { CheckFamily } from '@tooling/monorepo/config/local-verifying';

/**
 * Defines the plan one process holds, kept until something it was planned from changes.
 */
export interface PlanSession<P> {
  /**
   * The held plan, planned by the read that finds none held.
   */
  readonly current: () => P;
  /**
   * The call that drops the held plan, so the next read plans again.
   */
  readonly invalidate: () => void;
}

/**
 * Defines what a finished run of a check says about the plan it ran under.
 */
export interface CheckRun {
  /**
   * Whether the run left the working tree other than the plan snapshotted it.
   */
  readonly dirtied: boolean;
  readonly family: CheckFamily;
}

/**
 * Answers whether a check's run leaves the plan it ran under stale: it changed the working tree, or
 * it built a library.
 *
 * A build counts because a lint check's per-file key digests its import closure, which resolves an
 * import of a library through the library's `dist`.
 */
export const isPlanStaleAfter = ({ dirtied, family }: CheckRun): boolean =>
  dirtied || family === CheckFamily.Build;

/**
 * Creates the holder for one process's plan, which plans on the first read and again only on the
 * first read after an invalidation.
 *
 * A plan snapshots the working tree, diffs it against the fork point and resolves every lint
 * closure, so planning per check makes a run whose checks need several libraries plan once per
 * library. What a plan reads changes only when a check writes a file, which is what invalidates it.
 *
 * @param {() => P} plan The planner, run against the checkout as it stands when it is called.
 *
 * @returns {PlanSession<P>} A holder that has not planned yet.
 */
export const createPlanSession = <P,>(plan: () => P): PlanSession<P> => {
  let held: null | { readonly value: P } = null;
  return {
    current: () => {
      held ??= { value: plan() };
      return held.value;
    },
    invalidate: () => {
      held = null;
    },
  };
};
