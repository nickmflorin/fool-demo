import type { Result } from '@tooling/lib/errors';
import type { FenceLineKind } from '@tooling/lib/markdown';
import type { Subset } from '@tooling/lib/types';

import type { ReviewProcedureEvent } from '../../../../../config/pull-requests/review-procedure-events.mts';
import type { ReviewReader } from '../../../../../config/review-selection.mts';
import type { ReviewCorpusKind } from '../../../../../config/rules.mts';
import type { RevisionFileOptions, RevisionRange } from '../../../../rebase/index.mts';
import type { LinguistGeneratedOptions } from '../../../../regeneration/index.mts';
import type { ReviewedPaths } from '../../../../rules/selection/reviewing/review.mts';
import type { DiffBlockTexts, UnifiedDiff } from '../../../unified-diff.mts';
import type { CorrectnessEffort, ReviewedFileContent } from '../../classifications/constants.mts';
import type {
  ResolvedReviewChecks,
  ReviewCheck,
  ReviewConfig,
} from '../../classifications/index.mts';
import type {
  BlockComparison,
  ChangedFileKind,
  ChangedFileStatus,
  LeftOutGroup,
  MarkdownLineRole,
  SkippedTestReason,
  UnreviewableReason,
} from '../constants.mts';
import type { UnclassifiedPathsError } from '../errors.mts';
import type { ReviewFileClassificationsSchema } from '../schemas.mts';
import type { IReviewDiffSizes } from './diff-sizes.mts';
import type { z } from 'zod';

/**
 * Defines a file a review's diff changed, with the facts its classification is decided on.
 */
export type ChangedFile = (
  | (Exclude<ChangedFileStatusEntry, { readonly status: typeof ChangedFileStatus.Deleted }> & {
      /**
       * The file's first lines at the head commit of the range.
       */
      readonly leadingLines: readonly string[];
    })
  | (Extract<ChangedFileStatusEntry, { readonly status: typeof ChangedFileStatus.Deleted }> & {
      readonly leadingLines: readonly [];
    })
) & {
  /**
   * The runs of removed and added lines the change makes, or null where its added lines are
   * unknown.
   *
   * GitHub omits a file's patch from its listing of a pull request's files where the diff is too
   * large to show.
   */
  readonly blocks: null | readonly ChangedBlock[];
  /**
   * Whether `.gitattributes` marks the file `linguist-generated`, at the head commit of the range.
   */
  readonly linguistGenerated: boolean;
};

/**
 * Defines one contiguous run of removed and added lines in a file's diff.
 */
export interface ChangedBlock {
  readonly addedLines: readonly string[];
  /**
   * How the run is compared for a formatting-only change, or null where the file's head text was
   * needed and not read.
   */
  readonly comparison: BlockComparison | null;
  readonly removedLines: readonly string[];
}

/**
 * Defines the head lines of a changed file that a block touching them is compared strictly on.
 */
export interface StrictLines {
  /**
   * The head lines, numbered from one, on which a block is compared as written.
   */
  readonly exact: ReadonlySet<number>;
  /**
   * The head lines, numbered from one, on which a block is compared with the spaces at each line's
   * edges removed.
   */
  readonly trimmed: ReadonlySet<number>;
}

/**
 * Defines a changed file's path with its text at the head commit.
 */
export interface ChangedFileText {
  readonly path: string;
  /**
   * The file's text at the head commit, or null where it was not read.
   */
  readonly text: null | string;
}

/**
 * Defines a changed file's path with its text at the head commit, once that text was read.
 */
export interface ReadChangedFileText extends ChangedFileText {
  readonly text: string;
}

/**
 * Defines what a Markdown line's role is decided from, beside the line itself.
 */
export interface MarkdownRoleOptions {
  readonly kind: FenceLineKind | undefined;
  readonly previous: MarkdownLineRole;
}

/**
 * Describes one file's entry in git's name-status of a revision range.
 */
export type ChangedFileStatusEntry =
  | {
      readonly path: string;
      /**
       * Whether the rename leaves the content identical, which git reports as `R100`.
       */
      readonly pureRename: boolean;
      readonly status: typeof ChangedFileStatus.Renamed;
    }
  | {
      readonly path: string;
      readonly pureRename?: never;
      readonly status: typeof ChangedFileStatus.Added | typeof ChangedFileStatus.Modified;
    }
  | {
      readonly path: string;
      readonly pureRename?: never;
      readonly status: typeof ChangedFileStatus.Deleted;
    };

/**
 * Defines the verdict a review reaches on one changed file, discriminated by its
 * {@link ChangedFileKind}.
 */
export type FileClassification = (
  | {
      readonly content: ReviewedFileContent;
      readonly kind: typeof ChangedFileKind.Production;
      readonly reason?: never;
      readonly triggered?: never;
      readonly triggers?: never;
    }
  | {
      readonly content?: never;
      readonly kind: typeof ChangedFileKind.Test;
      readonly reason?: never;
      /**
       * Whether a trigger picked the file, which holds as well where its added lines are unknown.
       */
      readonly triggered: boolean;
      readonly triggers: readonly string[];
    }
  | {
      readonly content?: never;
      readonly kind: typeof ChangedFileKind.Unreviewable;
      readonly reason: UnreviewableReason;
      readonly triggered?: never;
      readonly triggers?: never;
    }
) & { readonly path: string };

/**
 * Defines the config and the per-review settings a review file classifier is built over.
 */
export interface ReviewFileClassifierOptions {
  readonly config: ReviewConfig;
  /**
   * The paths cut from the review to fit its size ceiling, each left out as
   * {@link UnreviewableReason.SizeCeiling}.
   */
  readonly cut?: ReadonlySet<string>;
  /**
   * The only changed paths in scope of the review, every other changed path left out as
   * {@link UnreviewableReason.OutsideDelta}, or absent where every changed path is in scope.
   *
   * An empty set leaves every changed path outside the delta.
   */
  readonly delta?: ReadonlySet<string>;
  /**
   * The only paths a pass reviews, every other path that would be reviewed left out as
   * {@link UnreviewableReason.EarlierPass}, or absent where every path is in the pass.
   */
  readonly only?: ReadonlySet<string>;
}

/**
 * Defines the file a formatting-only comparison of one block judges, and whether its line breaks
 * may move.
 */
export interface IsFormattingOnlyBlockOptions {
  readonly lineBreaksMayMove: boolean;
  readonly path: string;
}

/**
 * Defines one run's removed and added lines once a formatting-only comparison has normalized them.
 */
export interface ComparableBlock {
  readonly added: readonly string[];
  readonly removed: readonly string[];
}

/**
 * Defines a test trigger made ready to match changed files.
 */
export interface CompiledTrigger {
  readonly matches: (file: ChangedFile) => boolean;
  readonly name: string;
}

/**
 * Defines a classifier of the files a review's diff changed.
 */
export interface IReviewFileClassifier {
  /**
   * Classifies each changed file, in the order given, as unreviewable, a test file or a production
   * file.
   *
   * A file is unreviewable for the first of these reasons that holds of it:
   *
   * 1. Its `.gitattributes` mark is `linguist-generated`.
   * 2. The regenerated-files list names it.
   * 3. An unreviewable glob of the config matches it.
   * 4. One of its leading lines carries a generated-file header.
   * 5. It is outside the delta: the classifier was given the paths in scope of the review, and
   *    they do not include it.
   * 6. It was cut from the review to fit its size ceiling.
   * 7. It is deleted, it is not a test file, and the config does not list it among the deletions
   *    a review reads.
   * 8. It is a rename whose content is unchanged.
   * 9. Its change is formatting alone: it is a JavaScript, TypeScript, JSON, stylesheet or Markdown
   *    file that no formatting-only exclude glob of the config matches, it has at least one block,
   *    and every block removes text equal to the text it adds once each whitespace run outside a
   *    quoted string, or in a Markdown file outside an inline code span, is one space and, in a
   *    Markdown file, once each table delimiter row's dash runs are normalized. A block that
   *    touches a string or template literal that spans several lines or holds a template literal,
   *    or a Markdown code block or wrapped code span, is compared as written, and one that touches
   *    JSX text is compared with the spaces at its lines' edges removed. A block whose file's head
   *    text is unknown is never formatting alone. A block whose line breaks moved counts only in a
   *    file {@link MovableLineBreakPaths} matches, and only where none of its removed lines holds a
   *    line-comment marker.
   *
   * A deleted file that the config lists among the deletions a review reads is a production file.
   *
   * A deleted test file is a test file, and it counts as matching the trigger
   * {@link DeletedTestTriggerName} names. Where the files include a deleted test file, every added
   * test file counts as matching that trigger too, since git reports a test file moved with heavy
   * edits as one file deleted and another added.
   *
   * A test file counts as triggered where it matches at least one trigger, or where its added lines
   * are unknown, and its classification names every trigger it matched.
   *
   * A production file carries its content: prose where a prose glob of the config matches it, and
   * code otherwise.
   */
  classify(files: readonly ChangedFile[]): readonly FileClassification[];
}

/**
 * Defines a read of the leading lines of several files at one commit.
 */
export interface LeadingLinesOptions {
  readonly count: number;
  readonly paths: readonly string[];
  readonly ref: string;
}

/**
 * Defines the git operations that a review's changed files are built from.
 */
export interface IReviewChangedFilesGit {
  /**
   * Reads the name-status entry of each file a revision range changes.
   */
  getDiffStatuses(range: RevisionRange): Result<readonly ChangedFileStatusEntry[], Error>;
  /**
   * Reads the text of a file at a commit, or null where git cannot read the path there.
   */
  getFileTextAt(options: RevisionFileOptions): null | string;
  /**
   * Reads the first lines of each given file at a commit, keyed by path.
   */
  getLeadingLines(
    options: LeadingLinesOptions,
  ): Result<ReadonlyMap<string, readonly string[]>, Error>;
  /**
   * Reads which of the given paths `.gitattributes` marks `linguist-generated` at a commit.
   */
  getLinguistGeneratedPaths(
    options: Required<LinguistGeneratedOptions>,
  ): Result<ReadonlySet<string>, Error>;
  /**
   * Reads the unified diff of a revision range.
   */
  getUnifiedDiff(range: RevisionRange): Result<string, Error>;
}

/**
 * Defines the facts git reports for a range's changed files, each keyed by path.
 */
export interface ChangedFileFacts {
  /**
   * The runs of removed and added lines in each file's diff.
   */
  readonly blocks: ReadonlyMap<string, readonly DiffBlockTexts[]>;
  readonly leadingLines: ReadonlyMap<string, readonly string[]>;
  readonly linguistGenerated: ReadonlySet<string>;
  /**
   * The head text of each JavaScript, TypeScript or Markdown file modified, or renamed with edits,
   * or null where git could not read it.
   */
  readonly texts: ReadonlyMap<string, null | string>;
}

/**
 * Defines the git a builder of a review's changed files reads through.
 */
export interface ReviewChangedFilesOptions {
  readonly git: IReviewChangedFilesGit;
}

/**
 * Defines a builder of the files a revision range changed, each with the facts a review classifies
 * it on.
 */
export interface IReviewChangedFiles {
  /**
   * Reads the files a revision range changed, with the range's unified diff.
   */
  between(range: RevisionRange): Result<RangeChangedFiles, Error>;
}

/**
 * Defines a revision range's changes as git reports them, for a review to classify.
 */
export interface RangeChangedFiles {
  /**
   * The unified diff of the whole range.
   */
  readonly diff: string;
  readonly files: readonly ChangedFile[];
}

export type ReviewFileClassificationsData = z.infer<typeof ReviewFileClassificationsSchema>;

/**
 * Defines the reasons a review leaves a changed file out, a skipped test file's and an unreviewable
 * file's alike.
 */
export type LeftOutReason = SkippedTestReason | UnreviewableReason;

/**
 * Defines the classification of a changed test file.
 */
export type TestClassification = Extract<
  FileClassification,
  { readonly kind: typeof ChangedFileKind.Test }
>;

/**
 * Defines a changed file no reader of a review reads, with the reason it is left out.
 */
export interface LeftOutFile {
  readonly path: string;
  readonly reason: LeftOutReason;
}

/**
 * Defines what a review's file classifications are computed from: the revision range, the git it
 * is read through, the classifier's settings and the review's resolved checks.
 */
export interface ReviewFileClassificationsSource
  extends ReviewChangedFilesOptions, ReviewFileClassifierOptions {
  readonly checks: ResolvedReviewChecks;
  readonly range: RevisionRange;
}

/**
 * Defines the count of the test files a trigger picked, with every trigger they matched.
 */
export interface TestTally {
  readonly count: number;
  readonly triggers: readonly string[];
}

/**
 * Defines the paths and counts a review's file classifications are summarized from.
 */
export interface ClassificationTally {
  readonly leftOut: readonly LeftOutFile[];
  /**
   * The number of unreviewable files in each group the summary reports.
   */
  readonly leftOutCounts: Readonly<Record<LeftOutGroup, number>>;
  readonly production: readonly string[];
  /**
   * The test files each check reads.
   */
  readonly testsByCheck: Readonly<Record<ReviewCheck, readonly string[]>>;
  readonly triggeredTests: TestTally;
  /**
   * The number of test files no trigger picked.
   */
  readonly untriggeredTests: number;
}

/**
 * Defines, for each reader of a review, whether that reader is due to read the review.
 */
export interface ReviewReadersDue {
  readonly main: boolean;
  readonly tests: boolean;
}

/**
 * Defines the review procedure events that record which readers a classified review leaves due.
 */
export type ReviewClassificationEvent = Subset<
  ReviewProcedureEvent,
  | typeof ReviewProcedureEvent.MainListEmpty
  | typeof ReviewProcedureEvent.NoReaderDue
  | typeof ReviewProcedureEvent.ReadersDue
>;

/**
 * Defines one file a review writes to its output directory.
 */
export interface ClassificationFile {
  readonly name: string;
  readonly text: string;
}

/**
 * Defines the classifications of a review's changed files, with the paths each reader of the review
 * reads and the files no reader reads.
 */
export interface IReviewFileClassifications {
  readonly checks: ResolvedReviewChecks;
  /**
   * The effort the review gives its correctness check, which is `skipped` where that check reads
   * no file.
   */
  readonly correctnessEffort: CorrectnessEffort;
  /**
   * Measures the share of a unified diff that each path a reader of the review reads takes, with
   * whether the path is prose.
   */
  diffSizesOf(diff: UnifiedDiff): IReviewDiffSizes;
  /**
   * Whether at least one changed file has a reader.
   */
  readonly hasReviewable: boolean;
  /**
   * Whether a skipped test file, a formatting-only file or a file cut to fit the review's size
   * ceiling is among the files no reader reads.
   */
  readonly hasSkippedReview: boolean;
  /**
   * The files no reader reads, unreviewable files and skipped test files alike.
   */
  readonly leftOut: readonly LeftOutFile[];
  /**
   * The lines reporting each left-out file, its path and the label of its reason separated by a
   * tab.
   */
  readonly leftOutLines: readonly string[];
  /**
   * The kind of content the files of the main list hold, taken as a whole.
   */
  readonly mainListContent: ReviewedFileContent;
  narrowedTo(paths: readonly string[]): Result<IReviewFileClassifications, UnclassifiedPathsError>;
  /**
   * Lists the paths the given reader of the review reads: the code files for the main reader, and
   * the test files the rules check and the lenses read for the tests reader.
   */
  pathsFor(reader: ReviewReader): readonly string[];
  /**
   * Resolves the most readers the given reader's rules plan may list.
   *
   * The main review gives up the test reviewer's share of the review's reader ceiling where the
   * test reviewer is due.
   */
  readerLimitFor(reader: ReviewReader): number;
  /**
   * Resolves the readers of the review that are due.
   *
   * The main reader is due where a check that runs has code files to read, or where the
   * correctness check runs and reads test files. The tests reader is due where the rules check or
   * the lenses run and read test files.
   */
  readersDue(): ReviewReadersDue;
  /**
   * The review procedure event that records which readers of the review are due.
   */
  readonly readersDueEvent: ReviewClassificationEvent;
  /**
   * The paths at least one reader of the review reads, each listed once.
   */
  readonly reviewablePaths: readonly string[];
  /**
   * Cuts a unified diff down to the files a reader of the review reads.
   */
  reviewedDiffOf(diff: string): string;
  readonly reviewedPaths: ReviewedPaths;
  /**
   * The lines summarizing the classification: the correctness effort, the count of test files, with
   * how many a trigger picked, the triggers they matched and how many each check reads, or that no
   * check reads any, then the unreviewable files by group.
   */
  readonly summaryLines: readonly string[];
  /**
   * Lists the test files the given check reads.
   */
  testPathsFor(check: ReviewCheck): readonly string[];
  toJSON(): ReviewFileClassificationsData;
}

/**
 * Defines a reader of a review and the kind of corpus whose diff it is planned over.
 */
export interface ReviewCorpusDiffRequest {
  readonly corpus: ReviewCorpusKind;
  readonly reader: ReviewReader;
}

/**
 * Defines the classifications of the files a revision range changed, with the range's diff and
 * the size of each read path's share of it.
 */
export interface IReviewRangeClassifications {
  /**
   * The files the range's classification is written to.
   */
  readonly classificationFiles: readonly ClassificationFile[];
  readonly classifications: IReviewFileClassifications;
  /**
   * Cuts the range's diff down to the files the given reader of the review reads.
   */
  diffFor(reader: ReviewReader): string;
  /**
   * Cuts the range's diff down to the files a reader's corpus of the given kind is planned over.
   */
  diffForCorpus(request: ReviewCorpusDiffRequest): string;
  /**
   * The diff size of each path a reader of the review reads.
   */
  readonly diffSizes: IReviewDiffSizes;
  /**
   * Cuts the range's diff down to the test files the given check reads.
   */
  testDiffFor(check: ReviewCheck): string;
}
