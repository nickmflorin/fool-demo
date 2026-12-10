import type { FileError, Result } from '@tooling/lib/errors';
import type {
  IReviewDiffSizes,
  IReviewRangeClassifications,
  LoadedReviewPresets,
  ReviewCheckChoices,
  ReviewClassificationEvent,
  ReviewFileClassificationsSource,
  ReviewRulesFit,
  ReviewSelectionLists,
} from '@tooling/monorepo/model';

import type { ClassificationOutputError } from './errors.mts';

/**
 * Defines the cut proposal a classify-review-files run is asked to write.
 */
export interface ClassifyReviewFilesCutProposal {
  /**
   * The diff size the proposed cut aims to fit under, in place of what the reader ceiling admits.
   */
  readonly fitBytes?: number;
  /**
   * The path of the file the proposed paths are written to.
   */
  readonly path: string;
}

/**
 * Defines the parsed classify-review-files command line.
 */
export interface ClassifyReviewFilesArguments {
  readonly base: string;
  /**
   * The review check settings the flags answer, each absent where no flag answers it.
   */
  readonly choices: ReviewCheckChoices;
  /**
   * The path of the file listing the paths cut from the review to fit its size ceiling.
   */
  readonly cutFile?: string;
  /**
   * The cut proposal to write, or absent where no proposal was asked for.
   */
  readonly cutProposal?: ClassifyReviewFilesCutProposal;
  /**
   * The path of the file listing the only changed paths in scope of the review, or absent where
   * every changed path is in scope.
   */
  readonly deltaFile?: string;
  /**
   * Whether every setting the config leaves to be chosen, and no flag answers, takes its fallback
   * value.
   */
  readonly fallBack: boolean;
  readonly head: string;
  readonly out: string;
  /**
   * The path of the review passes record, or absent where the review runs in one pass.
   */
  readonly passFile?: string;
  /**
   * The rule selection the review loads its rules under, which a cut proposal is sized against.
   */
  readonly selection: ReviewSelectionLists;
}

/**
 * Defines what drawing a cut proposal takes.
 */
export interface ProposalLinesOfOptions {
  readonly diffSizes: IReviewDiffSizes;
  /**
   * The question whether a cut fits the reader ceiling, or absent where the rules check does not
   * run.
   */
  readonly fits?: ReviewRulesFit;
  readonly writeText: ClassifyReviewFilesEnvironment['writeText'];
}

/**
 * Defines what resolving the main reader's rules fit takes.
 */
export interface RulesFitOfOptions {
  readonly checks: ReviewFileClassificationsSource['checks'];
  readonly classified: IReviewRangeClassifications;
  readonly presetTable: LoadedReviewPresets['config']['presets'];
  readonly root: string;
  readonly selection: ReviewSelectionLists;
}

/**
 * Defines what recording a review pass takes.
 */
export interface RecordPassOfOptions {
  readonly classified: IReviewRangeClassifications;
  readonly cut: readonly string[];
  readonly writeText: ClassifyReviewFilesEnvironment['writeText'];
}

/**
 * Defines a cut proposal as it is reported.
 */
export interface CutProposalOutput {
  readonly lines: readonly string[];
  readonly paths: readonly string[];
  /**
   * Whether the proposal brings the rules plan within the reader ceiling, which is true where no
   * proposal was asked for.
   */
  readonly readerFits: boolean;
}

/**
 * Defines one file a classify-review-files run writes.
 */
export interface ClassificationOutput {
  readonly path: string;
  readonly text: string;
}

/**
 * Defines what the classify-review-files flow takes from its caller.
 */
export interface ClassifyReviewFilesEnvironment {
  readonly classify: (
    source: Omit<ReviewFileClassificationsSource, 'git'>,
  ) => Result<IReviewRangeClassifications, Error>;
  readonly loadConfig: () => Promise<Result<LoadedReviewPresets, FileError>>;
  /**
   * The read of the text of a file a flag names by path.
   */
  readonly readText: (path: string) => Result<string, Error>;
  /**
   * The record of which readers a successful run leaves due, called once per run.
   */
  readonly recordClassification: (event: ReviewClassificationEvent) => void;
  /**
   * The resolution of a path a flag names against the directory the command was run from.
   */
  readonly resolvePath: (path: string) => string;
  /**
   * The root of the checkout the rule library is read from.
   */
  readonly root: string;
  readonly writeText: (output: ClassificationOutput) => Result<string, ClassificationOutputError>;
}
