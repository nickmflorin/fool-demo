/**
 * Defines the ways reviews of several pull requests can run at once.
 */
export const ParallelReviewShape = Object.freeze({
  /**
   * One orchestrating subagent per pull request, each launching its own readers.
   */
  Agents: 'agents',
  /**
   * One pool of readers, every one launched by the calling session.
   */
  Pool: 'pool',
  /**
   * One background session per pull request.
   */
  Sessions: 'sessions',
  /**
   * The one pull request, reviewed by the calling session itself.
   */
  Single: 'single',
} as const);

export type ParallelReviewShape = (typeof ParallelReviewShape)[keyof typeof ParallelReviewShape];

/**
 * Defines where a parallel review plan's mode came from.
 */
export const ParallelReviewModeSource = Object.freeze({
  /**
   * The mode the review config sets.
   */
  Config: 'config',
  /**
   * A mode the request named, which outranks the config's.
   */
  Request: 'request',
} as const);

export type ParallelReviewModeSource =
  (typeof ParallelReviewModeSource)[keyof typeof ParallelReviewModeSource];

/**
 * Defines the corpora a parallel review plan reads its readers from.
 */
export const ParallelReviewCorpus = Object.freeze({
  /**
   * A corpus for each pull request, read from that pull request's plan files.
   */
  PullRequest: 'pull-request',
  /**
   * One corpus for the whole run, whose readers each name the pull requests they serve.
   */
  Run: 'run',
} as const);

export type ParallelReviewCorpus = (typeof ParallelReviewCorpus)[keyof typeof ParallelReviewCorpus];

/**
 * Defines the key that names one reader of one pull request's review, as `<number>:<reader>`.
 */
export const ParallelReviewReaderKeyPattern = /^(?<pullRequest>[1-9]\d*):(?<reader>[^\s,:]+)$/u;

/**
 * Defines what each shape's cap counts.
 */
export const ParallelReviewCapUnits = {
  [ParallelReviewShape.Agents]: 'subagents',
  [ParallelReviewShape.Pool]: 'subagents',
  [ParallelReviewShape.Sessions]: 'sessions',
  [ParallelReviewShape.Single]: 'review',
} as const satisfies Record<ParallelReviewShape, string>;
