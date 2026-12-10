import type { ReviewReader } from '../../../../../config/review-selection.mts';
import type { UnifiedDiff } from '../../../unified-diff.mts';

/**
 * Defines a changed path whose diff a review measures, with the reader whose diff carries it.
 */
export interface ReviewDiffPath {
  readonly path: string;
  readonly prose: boolean;
  readonly reader: ReviewReader;
}

/**
 * Defines a changed path's measured share of a review's diff.
 */
export interface ReviewDiffSize extends ReviewDiffPath {
  readonly bytes: number;
  readonly changedLines: number;
}

/**
 * Defines the diff a review's per-path sizes are measured from, and the paths measured in it.
 */
export interface ReviewDiffSizesSource {
  readonly diff: UnifiedDiff;
  readonly paths: readonly ReviewDiffPath[];
}

/**
 * Defines the options that set the size a review cut proposal fits the diff to.
 */
export interface CutProposalForOptions {
  /**
   * The diff size to cut toward, where it is smaller than the review corpus's diff ceiling.
   */
  readonly fitBytes?: number;
  /**
   * The test that a set of cut paths leaves every reader's diff within its ceiling, applied after
   * the byte walk to add the fewest further paths for which it holds.
   */
  readonly fits?: (cutPaths: readonly string[]) => boolean;
}

/**
 * Defines the paths a review would leave unreviewed to fit its diff, and the sizes that cut
 * leaves.
 */
export interface ReviewCutProposal {
  readonly bytesCut: number;
  /**
   * The diff size left for whichever reader's diff stays larger after the cut.
   */
  readonly bytesLeft: number;
  readonly paths: readonly string[];
  /**
   * Whether the cut satisfies the `fits` test the proposal was given, present only where a test was
   * given, and false where no further cut does, so that the proposal holds the byte-target cut
   * alone.
   */
  readonly readerFits?: boolean;
}

/**
 * Defines what the review cut tier of one changed path is decided from.
 */
export interface ReviewCutContext {
  readonly mainDirectories: ReadonlySet<string>;
  readonly size: ReviewDiffSize;
}

/**
 * Defines the running state of a review cut proposal as it walks the paths in cut order.
 */
export interface ReviewCutWalk {
  readonly bytesCut: number;
  readonly paths: readonly string[];
  readonly remaining: Readonly<Record<ReviewReader, number>>;
}

/**
 * Defines the per-path diff sizes of a review, and the cut that fits its diff.
 */
export interface IReviewDiffSizes {
  /**
   * The paths of the review, lowest risk first.
   */
  readonly cutOrder: readonly string[];
  cutProposalFor(options?: CutProposalForOptions): ReviewCutProposal;
  readonly summaryLines: readonly string[];
}
