/**
 * Defines the flags that decide whether a run planned less than an ordinary one.
 */
export interface RunScope {
  readonly base?: string;
  readonly skip?: string;
}

/**
 * Lists how an invocation planned less than a default run does, as gaps a local-verifying mark
 * names.
 *
 * The gaps are read off the flags the operator passed, never off the plan's derived `skipped` set.
 * That set always holds `review` on an ordinary run, because the corpus review is opt-in, so
 * judging by it makes every default run look narrowed, and the push gate reports a gap on every
 * push forever.
 *
 * The flag `--all` is deliberately not a narrowing. It plans every workspace, so a pass under it is
 * strictly more evidence than a default run rather than less.
 *
 * @returns {string[]} One gap per narrowing flag, and none for a default run.
 */
export const narrowingGapsOf = ({ base, skip }: RunScope): string[] => {
  const skipped = (skip ?? '').split(',').filter(Boolean);
  return [
    ...(base === undefined ? [] : [`measured from ${base} rather than the fork point`]),
    ...(skipped.length === 0 ? [] : [`skipped ${skipped.join(', ')}`]),
  ];
};

/**
 * Defines how much of a workspace's suite a plan runs, and how much of it coverage is measured
 * over.
 *
 * Only the specs reaching a changed shared tooling library file can change outcome, so
 * {@link CoverageMode.Related} runs those specs alone. Where those specs cannot be followed, or a
 * change every workspace reads is all that reaches the workspace, its whole suite is not the
 * change's to verify, so {@link CoverageMode.LeftToCi} hands it to CI, which runs every suite in
 * full.
 */
export const CoverageMode = Object.freeze({
  Delta: 'delta',
  Full: 'full',
  LeftToCi: 'left-to-ci',
  None: 'none',
  Related: 'related',
} as const);

export type CoverageMode = (typeof CoverageMode)[keyof typeof CoverageMode];

/**
 * Defines how a workspace is reached through a changed dependency: by files a related run can
 * follow, by files it cannot, or not at all.
 */
export const DependencyReach = Object.freeze({
  Follows: 'follows',
  None: 'none',
  Unfollowable: 'unfollowable',
} as const);

export type DependencyReach = (typeof DependencyReach)[keyof typeof DependencyReach];

/**
 * Defines a workspace's reach through its changed dependencies where a related run can follow it,
 * or where no related run applies.
 */
export interface FollowableReach {
  readonly reach: Exclude<DependencyReach, typeof DependencyReach.Unfollowable>;
  readonly reason?: never;
}

/**
 * Defines a workspace's reach through changed dependency files that a related run cannot follow.
 */
export interface UnfollowableReach {
  readonly reach: typeof DependencyReach.Unfollowable;
  readonly reason: string;
}

/**
 * Defines how a workspace that neither a change of its own nor a root cause holds is reached
 * through its changed dependencies.
 */
export type UnheldReach = FollowableReach | UnfollowableReach;

/**
 * Defines the decision to leave a workspace's whole suite to CI.
 */
export interface LeftToCiCoverage {
  readonly mode: typeof CoverageMode.LeftToCi;
  readonly reason: string;
}

/**
 * Defines a decision that runs a workspace's suite locally, in whole or in part.
 */
export interface MeasuredCoverage {
  readonly mode: Exclude<CoverageMode, typeof CoverageMode.LeftToCi>;
  readonly reason?: never;
}

/**
 * Defines the {@link CoverageMode} a plan gives a workspace's suite, carrying the reason where the
 * mode leaves the suite to CI.
 */
export type CoverageDecision = LeftToCiCoverage | MeasuredCoverage;

/**
 * Defines what a plan's change holds a workspace by, where an own change outranks a root cause.
 */
export const WorkspaceHold = Object.freeze({
  /**
   * Neither an own change nor a root cause.
   */
  Neither: 'neither',
  /**
   * A file the branch changed that the workspace owns, at a reach that can move coverage.
   */
  OwnChange: 'own-change',
  /**
   * A change every workspace reads, such as a root manifest that moves resolution or a suite input
   * every runner config imports, as all that reaches the workspace.
   */
  RootCauseOnly: 'root-cause-only',
} as const);

export type WorkspaceHold = (typeof WorkspaceHold)[keyof typeof WorkspaceHold];

/**
 * Defines a workspace held by a file of its own that the branch changed.
 */
export interface OwnChangeHolding {
  readonly dependencyReach?: never;
  readonly hold: typeof WorkspaceHold.OwnChange;
  readonly reason?: never;
}

/**
 * Defines a workspace reached by nothing but a change every workspace reads.
 */
export interface RootCauseHolding {
  readonly dependencyReach?: never;
  readonly hold: typeof WorkspaceHold.RootCauseOnly;
  /**
   * The reason the workspace's suite is left to CI, naming the change every workspace reads that
   * alone reaches it.
   */
  readonly reason: string;
}

/**
 * Defines a workspace that neither a change of its own nor a root cause holds.
 */
export interface UnheldHolding {
  readonly dependencyReach: UnheldReach;
  readonly hold: typeof WorkspaceHold.Neither;
  readonly reason?: never;
}

/**
 * Defines what a plan's change holds a workspace by, with the facts each {@link WorkspaceHold}
 * carries.
 */
export type WorkspaceHolding = OwnChangeHolding | RootCauseHolding | UnheldHolding;

/**
 * Defines the facts that bear on a workspace's {@link CoverageMode} whatever holds the workspace.
 */
export interface CoverageBasis {
  readonly hasCoverageScript: boolean;
  /**
   * Whether the plan measures the workspace in full: under `--all` or with an `--include` naming
   * its test check.
   */
  readonly measuredInFull: boolean;
}

/**
 * Defines the facts about a workspace, within one plan, that decide its {@link CoverageDecision}.
 */
export type CoverageFacts = CoverageBasis & WorkspaceHolding;

const unheldCoverageOf = (dependencyReach: UnheldReach): CoverageDecision => {
  switch (dependencyReach.reach) {
    case DependencyReach.Follows:
      return { mode: CoverageMode.Related };
    case DependencyReach.None:
      return { mode: CoverageMode.None };
    case DependencyReach.Unfollowable:
      return { mode: CoverageMode.LeftToCi, reason: dependencyReach.reason };
  }
};

/**
 * Decides how much of a workspace's suite a plan runs and how much of it coverage is measured over,
 * with the reason where the suite is left to CI.
 */
export const coverageModeOf = (facts: CoverageFacts): CoverageDecision => {
  if (facts.measuredInFull) {
    return { mode: facts.hasCoverageScript ? CoverageMode.Full : CoverageMode.None };
  }
  switch (facts.hold) {
    case WorkspaceHold.Neither:
      return facts.hasCoverageScript
        ? unheldCoverageOf(facts.dependencyReach)
        : { mode: CoverageMode.None };
    case WorkspaceHold.OwnChange:
      return { mode: facts.hasCoverageScript ? CoverageMode.Delta : CoverageMode.None };
    case WorkspaceHold.RootCauseOnly:
      return { mode: CoverageMode.LeftToCi, reason: facts.reason };
  }
};
