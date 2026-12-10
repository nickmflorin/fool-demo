import type {
  FileNotFoundError,
  InvalidFileError,
  Result,
  UnreadableFileError,
} from '@tooling/lib/errors';

import type {
  ReviewCorpusEmptyReaderError,
  ReviewCorpusRunMemberError,
  ReviewCorpusSplitError,
} from './errors.mts';
import type { ReviewLensesOptions, ReviewReading, ReviewRulesOptions } from './review.mts';
import type { ReviewReader } from '../../../../config/review-selection.mts';
import type {
  ReviewCorpusExcessKind,
  ReviewCorpusKind,
  ReviewCorpusLeadReader,
  ReviewCorpusSlicePrefix,
  ReviewCorpusTestsReader,
  ReviewCorpusTestsSlicePrefix,
} from '../../../../config/rules.mts';
import type { IReviewFileClassifications } from '../../../github/reviews/file-classification/index.mts';
import type { IRepository } from '../../../repository/types.mts';
import type { ReviewCorpusPlanRecordSchema } from '../../schemas.mts';
import type { ILibraryRule } from '../../types.mts';
import type { z } from 'zod';

/**
 * Defines one rule of a review corpus, with the text a reader is handed for it.
 */
export interface ReviewCorpusEntry {
  /**
   * The text a reader is handed for the rule, which for a review lens is the whole file with its
   * frontmatter.
   */
  readonly body: string;
  /**
   * The changed files the rule governs.
   */
  readonly paths: readonly string[];
  readonly rule: ILibraryRule;
}

/**
 * Defines the stretch of a corpus a reader reads, from its first file to its last.
 */
export interface ReviewChunkRange {
  readonly first: string;
  /**
   * The number of rule headings across the stretch.
   */
  readonly headings: number;
  readonly last: string;
}

/**
 * Defines the review lenses and the rules a review's classified paths select, across every reader
 * that reviews at least one of them.
 */
export interface IReviewPathSelection {
  /**
   * The review lenses the paths select by path alone, each once.
   */
  readonly lenses: readonly ReviewCorpusEntry[];
  /**
   * The number of selected rules that do not attach when a file they govern is read.
   */
  readonly notLoadedOnReadCount: number;
  /**
   * The rules the paths select, each once.
   */
  readonly rules: readonly ReviewCorpusEntry[];
}

/**
 * Defines what an {@link IReviewPathSelection} is selected from: a review's classified paths and
 * the library's rules.
 */
export interface ReviewPathSelectionSource {
  readonly classified: Pick<IReviewFileClassifications, 'pathsFor' | 'reviewedPaths'>;
  readonly entries: readonly ILibraryRule[];
}

/**
 * Defines the parts of the repository an {@link IReviewFocusReach} check reads.
 */
export type ReviewFocusReachSource = Pick<
  IRepository,
  'findWorkspace' | 'library' | 'resolve' | 'trackedPaths' | 'workspaces'
>;

/**
 * Defines the check that the committed review-focus corpus reaches every workspace holding React
 * source.
 */
export interface IReviewFocusReach {
  /**
   * The findings of the check, one line each: a workspace whose React source no review lens
   * selects, or tracked React source of which no declared workspace holds any, so nothing was
   * sampled.
   */
  readonly defects: readonly string[];
}

/**
 * Defines what a review corpus plan is built from: one corpus's entries, the size of the diff for
 * the focus and the rules corpus, and, for the rules corpus, the bytes of diff each file takes, the
 * order a cut removes files in, the grounded rules that fill its lead reader and the bytes the plan
 * counts beside the rules.
 *
 * The rules variant also takes the checkout `root`. A transcript records a whole-file read as an
 * absolute path, so the root turns the code-review rule's repository-relative path into the one a
 * reader's read is matched against.
 */
export type ReviewCorpusPlanSource =
  | {
      readonly corpus: typeof ReviewCorpusKind.Focus;
      readonly cutOrder?: never;
      readonly diffBytes: number;
      readonly diffs?: never;
      readonly entries: readonly ReviewCorpusEntry[];
      readonly grounded?: never;
      readonly lensBytes?: never;
      /**
       * The reader of the review the plan is written for.
       *
       * @default ReviewReader.Main
       */
      readonly reader?: ReviewReader;
      readonly readerLimit?: never;
      readonly root?: never;
    }
  | {
      readonly corpus: typeof ReviewCorpusKind.Grounded;
      readonly cutOrder?: never;
      readonly diffBytes?: never;
      readonly diffs?: never;
      readonly entries: readonly ReviewCorpusEntry[];
      readonly grounded?: never;
      readonly lensBytes?: never;
      /**
       * The reader of the review the plan is written for.
       *
       * @default ReviewReader.Main
       */
      readonly reader?: ReviewReader;
      readonly readerLimit?: never;
      readonly root?: never;
    }
  | {
      readonly corpus: typeof ReviewCorpusKind.Rules;
      /**
       * The files in the order a cut removes them, lowest risk first, or absent where the caller
       * has none, in which case a refusal offers no figure.
       */
      readonly cutOrder?: readonly string[];
      /**
       * The size of the diff alone in bytes.
       */
      readonly diffBytes: number;
      /**
       * The bytes of diff each file takes, keyed by path, which the layout costs a slice from.
       */
      readonly diffs: ReadonlyMap<string, number>;
      readonly entries: readonly ReviewCorpusEntry[];
      readonly grounded?: () => readonly ILibraryRule[];
      readonly lensBytes: number;
      /**
       * The reader of the review the plan is written for.
       *
       * @default ReviewReader.Main
       */
      readonly reader?: ReviewReader;
      /**
       * The most readers the plan may list.
       *
       * @default ReviewCorpusBudgets.maxReaders
       */
      readonly readerLimit?: number;
      readonly root?: string;
    };

/**
 * Defines why a review corpus plan is refused for passing a ceiling.
 */
export type ReviewCorpusExcess =
  | {
      readonly bytes: number;
      readonly kind: typeof ReviewCorpusExcessKind.Diff;
      readonly limit: number;
      readonly line: string;
      readonly readers?: never;
      readonly route: string;
    }
  | {
      readonly bytes?: never;
      readonly kind: typeof ReviewCorpusExcessKind.Readers;
      readonly limit: number;
      readonly line: string;
      readonly readers: number;
      readonly route: string;
    };

/**
 * Defines the reader count of a review corpus plan, the ceiling it is judged against, and the diff
 * whose fitting size a refusal names.
 */
export interface ReviewCorpusReadersExcessOptions {
  /**
   * The plan's diff, or absent where the plan has no single diff to fit.
   */
  readonly diff?: ReviewCorpusDiffFit;
  readonly limit: number;
  readonly readers: number;
}

/**
 * Defines the size of a review corpus plan's diff, beside the diff bytes left after the shortest
 * cut-order prefix that brings the plan within its reader ceiling, or null where none does.
 *
 * Where no cut order was given, no figure is offered, and the refusal must not claim that any size
 * fits.
 */
export type ReviewCorpusDiffFit =
  | {
      readonly bytes: number;
      /**
       * The diff bytes left after the shortest cut-order prefix that fits, or null where none does.
       */
      readonly fittingBytes: () => null | number;
      readonly hasCutOrder: true;
    }
  | {
      readonly bytes: number;
      readonly fittingBytes?: never;
      readonly hasCutOrder: false;
    };

/**
 * Defines the rules plan source, the cut order and the reader ceiling a fitting cut is searched
 * against.
 */
export interface ReviewCorpusFittingDiffOptions {
  /**
   * The files in the order the search removes them, lowest risk first.
   */
  readonly cutOrder: readonly string[];
  readonly limit: number;
  readonly source: ReviewCorpusRulesSource;
}

/**
 * Defines what a review corpus reader's allowance of rule bytes is reckoned from.
 */
export interface ReviewCorpusAllowanceOptions {
  /**
   * The bytes the reader reads beside its rules.
   */
  readonly alongsideBytes: number;
  /**
   * The bytes the reader holds in all, its rules included.
   */
  readonly capacity: number;
}

/**
 * Defines the cost of reading a review corpus plan, in readers and in the tokens they read between
 * them.
 */
export interface ReviewCorpusCost {
  readonly readers: number;
  readonly tokens: number;
}

/**
 * Defines the name of a review corpus's reader: the lead reader, the lead reader of one pull
 * request in a run, numbered for that pull request, the test reviewer's reader, or a slice reader
 * of either, numbered from 1.
 */
export type ReviewCorpusReaderName =
  | `${typeof ReviewCorpusLeadReader}-${number}`
  | `${typeof ReviewCorpusSlicePrefix}${number}`
  | `${typeof ReviewCorpusTestsSlicePrefix}${number}`
  | typeof ReviewCorpusLeadReader
  | typeof ReviewCorpusTestsReader;

/**
 * Defines one chunk of a review corpus: the rules a reader receives in one read.
 */
export interface ReviewCorpusChunk {
  /**
   * The size in bytes its packing counted for the chunk: its opening and the size of each entry.
   */
  readonly bytes: number;
  readonly entries: readonly ReviewCorpusEntry[];
}

/**
 * Defines how review corpus entries are packed into chunks.
 */
export interface ReviewCorpusPackingOptions {
  /**
   * The bytes a chunk may reach before the next entry opens another.
   */
  readonly budget: number;
  /**
   * The bytes a chunk counts before its first entry.
   */
  readonly openingBytes: number;
  /**
   * The bytes one entry counts toward its chunk.
   */
  readonly sizeOf: (entry: ReviewCorpusEntry) => number;
}

/**
 * Defines one pull request a reader serves, with the files whose diff the reader reads there.
 */
export interface ReviewCorpusServedPullRequest {
  readonly number: number;
  /**
   * The files whose diff the reader reads in the pull request, or null where it reads the whole
   * diff.
   */
  readonly paths: null | readonly string[];
}

/**
 * Defines one live reader of a review corpus plan, as its read plan lists it, which a reader a
 * split replaced is not.
 */
export interface ReviewCorpusReader {
  /**
   * The files the reader reads whole beyond its chunk files.
   */
  readonly alsoRead: readonly string[];
  /**
   * The bytes of rule text the reader is handed.
   */
  readonly bytes: number;
  /**
   * The names of the chunk files the reader reads, in chunk order.
   */
  readonly files: readonly string[];
  /**
   * The number of rule headings the reader receives across its chunks.
   */
  readonly headings: number;
  readonly name: ReviewCorpusReaderName;
  /**
   * The changed files the reader's rules govern, whose diff it reads, or absent for a reader that
   * reads the whole diff.
   */
  readonly paths?: readonly string[];
  readonly served?: readonly ReviewCorpusServedPullRequest[];
}

/**
 * Defines one reader of a review corpus layout with the rules it is handed, before they are packed
 * into chunks.
 */
export interface ReviewCorpusLayoutReader {
  /**
   * The files the reader reads whole beyond its rules.
   */
  readonly alsoRead: readonly string[];
  readonly entries: readonly ReviewCorpusEntry[];
  readonly name: ReviewCorpusReaderName;
  /**
   * The changed files the reader's rules govern, whose diff it reads, or absent for a reader that
   * reads the whole diff.
   */
  readonly paths?: readonly string[];
  readonly served?: readonly ReviewCorpusServedPullRequest[];
}

/**
 * Defines the readers of a review corpus and the rules each of them is handed, before a plan packs
 * the rules into chunks.
 */
export interface IReviewCorpusLayout {
  readonly corpus: ReviewCorpusKind;
  /**
   * The bytes the layout's live readers read between them, the diffs and the files each reads
   * whole included.
   */
  readonly costBytes: number;
  /**
   * Every rule of the corpus, in corpus order.
   */
  readonly entries: readonly ReviewCorpusEntry[];
  /**
   * The ceiling the layout passes, or null where it passes none.
   */
  readonly excess: null | ReviewCorpusExcess;
  /**
   * Whether the corpus is split between lead readers and slice readers rather than handed to one
   * reader whole.
   */
  readonly isSliced: boolean;
  /**
   * The readers the layout began with, before any split replaced one.
   */
  readonly readers: readonly ReviewCorpusLayoutReader[];
  /**
   * Resolves why a reader cannot be split.
   *
   * @param {string} name The name of the reader to split.
   *
   * @returns {null | ReviewCorpusSplitFailure}
   *   The reason the reader cannot be split, or null where it can.
   */
  splitFailureOf(name: string): null | ReviewCorpusSplitFailure;
  /**
   * Each reader a split replaced with the readers that took its place, in the order the splits were
   * named.
   */
  readonly splits: readonly ReviewCorpusLayoutSplit[];
  /**
   * Derives the layout with one more reader split, a slice reader replaced by two that each take
   * half of its rules and a lead shedding its other rules to slice readers, leaving this layout
   * unchanged.
   */
  withSplit(name: string): IReviewCorpusLayout;
}

/**
 * Defines the size of a diff and the words the line of its excess names it by.
 */
export interface ReviewCorpusDiffExcessOptions {
  readonly bytes: number;
  readonly limit: number;
  /**
   * The words the excess line opens on to name the diff, such as `the diff`.
   */
  readonly subject: string;
}

/**
 * Defines one pull request of a run, with the rules selected for its files.
 */
export interface ReviewCorpusRunMember {
  /**
   * The size in bytes of the diff file the run file names for the pull request.
   */
  readonly diffBytes: number;
  /**
   * The bytes of diff each file of the pull request takes, keyed by path.
   */
  readonly diffs: ReadonlyMap<string, number>;
  /**
   * The rules the lenses selected for the pull request are grounded in.
   */
  readonly grounded: readonly ILibraryRule[];
  /**
   * The bytes of the lenses selected for the pull request.
   */
  readonly lensBytes: number;
  readonly number: number;
  readonly rules: readonly ReviewCorpusEntry[];
}

/**
 * Defines what the plan of a run's rules corpus is built from.
 */
export interface ReviewCorpusRunSource {
  /**
   * Every rule that some pull request of the run selects, each once, in library order.
   */
  readonly entries: readonly ReviewCorpusEntry[];
  /**
   * The pull requests of the run, in the order the run file lists them.
   */
  readonly members: readonly ReviewCorpusRunMember[];
  readonly reader: ReviewReader;
  /**
   * The most readers the plan may list.
   */
  readonly readerLimit: number;
  /**
   * The root of the checkout under review.
   */
  readonly root: string;
}

/**
 * Defines what a run's layout is built from: the run's source and the names of the readers to
 * split.
 */
export interface ReviewCorpusRunLayoutSource {
  readonly source: ReviewCorpusRunSource;
  readonly splits: readonly string[];
}

/**
 * Defines a reader of a run's layout, which always names the pull requests it serves.
 */
export interface ReviewCorpusRunLayoutReader extends ReviewCorpusLayoutReader {
  readonly served: readonly ReviewCorpusServedPullRequest[];
}

/**
 * Defines the ways a split replaces one reader of a review corpus plan.
 */
export const ReviewCorpusSplitKind = Object.freeze({
  /**
   * A slice reader replaced by two slice readers that each take half of its rules.
   */
  Halved: 'halved',
  /**
   * A lead reader that keeps the convention-reading part and the code review rule, and hands its
   * other rules to new slice readers.
   */
  Shed: 'shed',
} as const);

export type ReviewCorpusSplitKind =
  (typeof ReviewCorpusSplitKind)[keyof typeof ReviewCorpusSplitKind];

/**
 * Defines the readers a split puts in place of the reader it replaces, of which there are always
 * two or more.
 */
export type ReviewCorpusProducedReaders<Reader> = readonly [Reader, Reader, ...Reader[]];

/**
 * Defines one reader a split replaced, with the readers put in its place, at whichever stage of
 * planning the readers are typed for.
 */
export interface ReviewCorpusSplitOf<Reader> {
  readonly kind: ReviewCorpusSplitKind;
  /**
   * The readers put in place of the replaced one, a shed lead's kept part first.
   */
  readonly produced: ReviewCorpusProducedReaders<Reader>;
  readonly replaced: ReviewCorpusReaderName;
}

/**
 * Defines the answer to splitting a lead reader: either the reason it cannot be split, or the split
 * that replaces it.
 *
 * @template Split The split a lead that can be split yields.
 */
export type ReviewCorpusLeadSplit<Split> =
  | { readonly failure: ReviewCorpusSplitFailure; readonly split?: never }
  | { readonly failure?: never; readonly split: Split };

/**
 * Defines a lead reader's rules divided by whether a split of the lead may move them.
 */
export interface ReviewCorpusLeadParts {
  /**
   * The convention-reading part and the code review rule, which a lead keeps through a split.
   */
  readonly fixed: readonly ReviewCorpusEntry[];
  /**
   * Every other rule of the lead, which a split of the lead hands to slice readers.
   */
  readonly rest: readonly ReviewCorpusEntry[];
}

/**
 * Defines a split of a reader of a run's layout, with the readers put in its place.
 */
export type ReviewCorpusRunLayoutSplit = ReviewCorpusSplitOf<ReviewCorpusRunLayoutReader>;

/**
 * Defines a lead reader of a run's layout and the rules it holds.
 */
export interface ReviewCorpusRunLead {
  readonly entries: readonly ReviewCorpusEntry[];
  readonly name: ReviewCorpusReaderName;
  /**
   * The positions in the run of the pull requests the lead serves.
   */
  readonly positions: readonly number[];
}

/**
 * Defines what a reader of a run's layout is built from.
 */
export interface ReviewCorpusRunReaderSource extends ReviewCorpusRunLead {
  /**
   * The files the reader reads whole beyond its rules.
   */
  readonly alsoRead: readonly string[];
}

/**
 * Defines the readers a run's layout begins with, before any split replaces one.
 */
export interface ReviewCorpusRunBase {
  /**
   * Whether the corpus is split between lead readers and slice readers rather than handed to one
   * reader whole.
   */
  readonly isSliced: boolean;
  /**
   * The names of the lead readers, each of which a split keeps under its own name.
   */
  readonly leads: ReadonlySet<ReviewCorpusReaderName>;
  readonly readers: readonly ReviewCorpusRunLayoutReader[];
}

/**
 * Defines one slice of a run's shared rules, before it is handed to a slice reader.
 */
export interface ReviewCorpusRunSlice {
  /**
   * The bytes of the slice's rules.
   */
  readonly bytes: number;
  readonly entries: readonly ReviewCorpusEntry[];
  /**
   * The positions in the run of the pull requests whose rules the slice holds.
   */
  readonly positions: readonly number[];
}

/**
 * Defines the test of whether the lead of the pull request at a position in the run already holds
 * the rule at a path.
 */
export type ReviewCorpusRunHeldTest = (position: number, rulePath: string) => boolean;

/**
 * Defines one pull request a run's slice serves, with the sorted files the slice's rules govern in
 * it.
 */
export interface ReviewCorpusRunServedPaths {
  readonly member: ReviewCorpusRunMember;
  readonly paths: readonly string[];
}

/**
 * Defines a rule of a run that a slice must carry, with the pull requests it reaches there.
 */
export interface ReviewCorpusRunReach {
  readonly entry: ReviewCorpusEntry;
  /**
   * The positions in the run of the pull requests that select the rule and whose lead does not
   * hold it.
   */
  readonly positions: readonly number[];
}

/**
 * Defines what is read for one pull request of a run before its rules are selected.
 */
export interface ReviewCorpusRunMemberReading {
  /**
   * The text the pull request's diff adds to each file, keyed by the file's new path.
   */
  readonly addedText: ReadonlyMap<string, string>;
  /**
   * The size in bytes of the diff file the run file names for the pull request.
   */
  readonly diffBytes: number;
  /**
   * The bytes of diff each file of the pull request takes, keyed by path.
   */
  readonly diffs: ReadonlyMap<string, number>;
  readonly number: number;
  /**
   * The most readers the pull request's own classification allows the reader.
   */
  readonly readerLimit: number;
  readonly reading: ReviewReading;
}

/**
 * Defines what a run plans its rules corpus from, each of its pull requests already read.
 */
export interface ReviewCorpusRunSources extends ReviewRulesOptions {
  /**
   * The rules of the library the run selects from.
   */
  readonly library: readonly ILibraryRule[];
  /**
   * The pull requests of the run that the reader reads, in the order the run file lists them.
   */
  readonly members: readonly ReviewCorpusRunMemberReading[];
  readonly reader: ReviewReader;
  /**
   * The root of the checkout under review.
   */
  readonly root: string;
}

/**
 * Defines what a run is read from: its run file, and what a run is built from beside its pull
 * requests.
 */
export interface ReviewCorpusRunReadOptions extends Omit<ReviewCorpusRunSources, 'members'> {
  /**
   * The path of the run file, whose directory the paths it lists are relative to.
   */
  readonly path: string;
}

/**
 * Defines what one pull request a run file lists is read with.
 */
export interface ReviewCorpusRunMemberReadOptions {
  /**
   * The directory of the run file, which the pull request's paths are relative to.
   */
  readonly directory: string;
  readonly reader: ReviewReader;
  /**
   * The path of the run file, which a refusal of the pull request names.
   */
  readonly runFile: string;
}

/**
 * Defines what one pull request of a run is read from once the text of its diff is in hand.
 */
export interface ReviewCorpusRunMemberTextSource extends Pick<
  ReviewCorpusRunMemberReading,
  'number' | 'readerLimit' | 'reading'
> {
  /**
   * The text of the diff the reader reads for the pull request.
   */
  readonly text: string;
}

/**
 * Defines one pull request of a run whose classification and diff are already in hand.
 */
export interface ReviewCorpusRunClassifiedMember {
  readonly classifications: IReviewFileClassifications;
  /**
   * The text of the diff the reader reads for the pull request.
   */
  readonly diff: string;
  readonly number: number;
}

/**
 * Defines what {@link ReviewCorpusRun.classified} plans a run from, each pull request's
 * classification and diff already in hand.
 */
export interface ReviewCorpusRunClassifiedSources extends Omit<ReviewCorpusRunSources, 'members'> {
  readonly members: readonly ReviewCorpusRunClassifiedMember[];
}

/**
 * Defines why a run could not be read.
 */
export type ReviewCorpusRunReadError =
  | FileNotFoundError
  | InvalidFileError
  | ReviewCorpusEmptyReaderError
  | ReviewCorpusRunMemberError
  | UnreadableFileError;

/**
 * Defines a split of a reader of a layout, with the readers put in its place.
 */
export type ReviewCorpusLayoutSplit = ReviewCorpusSplitOf<ReviewCorpusLayoutReader>;

/**
 * Defines what a review corpus layout is built from: the plan's source and the names of the readers
 * to split.
 */
export interface ReviewCorpusLayoutSource {
  readonly source: ReviewCorpusPlanSource;
  readonly splits: readonly string[];
}

/**
 * Defines the variant of {@link ReviewCorpusPlanSource} that plans the rules corpus.
 */
export type ReviewCorpusRulesSource = Extract<
  ReviewCorpusPlanSource,
  { readonly corpus: typeof ReviewCorpusKind.Rules }
>;

/**
 * Defines a layout reader with the chunks its rules are packed into and the number of its first
 * chunk.
 */
export interface ReviewCorpusAssignment extends ReviewCorpusLayoutReader {
  readonly chunks: readonly ReviewCorpusChunk[];
  /**
   * The plan-wide number of the reader's first chunk.
   */
  readonly first: number;
}

/**
 * Defines the assignments of a plan's readers, the readers the layout began with apart from those a
 * split produced.
 */
export interface ReviewCorpusAssignments {
  readonly base: readonly ReviewCorpusAssignment[];
  readonly splits: readonly ReviewCorpusSplitOf<ReviewCorpusAssignment>[];
}

/**
 * Defines a chunk with its number counted from 1 across every reader of the plan.
 */
export interface ReviewCorpusNumberedChunk {
  readonly chunk: ReviewCorpusChunk;
  readonly number: number;
}

/**
 * Defines a reader a split replaced, the readers that took its place and the way it was split.
 */
export interface ReviewCorpusReplacement {
  readonly kind: ReviewCorpusSplitKind;
  readonly readers: ReviewCorpusProducedReaders<ReviewCorpusReader>;
  readonly replaced: ReviewCorpusReaderName;
}

/**
 * Defines a chunk file a plan writes: its name and its text.
 */
export interface ReviewCorpusChunkFile {
  readonly name: string;
  readonly text: string;
}

/**
 * Defines the reasons a review corpus plan refuses to split one of its readers, which
 * {@link ReviewCorpusSplitError} reports.
 */
export const ReviewCorpusSplitFailure = Object.freeze({
  /**
   * A lead reader that holds no rule beyond the convention-reading part and the code review rule,
   * so nothing would move to a slice.
   */
  BareLead: 'bare-lead',
  /**
   * A reader whose split would take a plan that is within its reader limit past that limit.
   */
  ReaderCeiling: 'reader-ceiling',
  /**
   * A slice reader that holds one rule of its own beyond the convention-reading part.
   */
  SingleRule: 'single-rule',
  /**
   * A name that is no live reader of the plan.
   */
  Unknown: 'unknown',
  /**
   * The lead reader of a corpus that is never split between readers.
   */
  WholeCorpus: 'whole-corpus',
} as const);

export type ReviewCorpusSplitFailure =
  (typeof ReviewCorpusSplitFailure)[keyof typeof ReviewCorpusSplitFailure];

export type ReviewCorpusPlanRecord = z.infer<typeof ReviewCorpusPlanRecordSchema>;

/**
 * Defines a plan for handing one review corpus to its readers.
 */
export interface IReviewCorpusPlan {
  /**
   * Renders one chunk under a line naming its number, each of its rules under a heading naming the
   * rule's path.
   *
   * @param {number} index The chunk's number, counted from 1 across every reader.
   *
   * @throws {RangeError} If the plan has no chunk of that number.
   */
  chunk(index: number): string;
  readonly chunkFiles: readonly ReviewCorpusChunkFile[];
  readonly corpus: ReviewCorpusKind;
  /**
   * The number of readers the plan lists and the tokens they read between them, which for a rules
   * corpus counts the whole diff of each pull request for a lead reader and only the diff of the
   * files its rules govern for a slice reader, and the code-review rule once more for each slice
   * reader that also reads its file whole.
   */
  readonly cost: ReviewCorpusCost;
  /**
   * The ceiling the plan passes, or null where it passes none or is a grounded corpus.
   */
  readonly excess: null | ReviewCorpusExcess;
  /**
   * The chunk file names of every reader, in chunk order.
   */
  readonly files: readonly string[];
  /**
   * Whether the corpus is split between a lead reader and slice readers rather than handed to one
   * reader whole.
   */
  readonly isSliced: boolean;
  /**
   * The repository-relative path of each rule in the corpus, one per line, in corpus order.
   */
  readonly listing: string;
  /**
   * The read plan: the chunks each reader runs, and the number of rule headings it should receive.
   */
  readonly manifest: string;
  /**
   * The live readers alone, with the halves of a split in place of the reader each replaced.
   */
  readonly readers: readonly ReviewCorpusReader[];
  /**
   * The plan as its plan file stores it, for a reader's coverage to be checked against.
   */
  readonly record: ReviewCorpusPlanRecord;
  /**
   * Each reader a split replaced with the readers that took its place, empty where no split was
   * made.
   */
  readonly replacements: readonly ReviewCorpusReplacement[];
  /**
   * Splits each named reader: a slice reader is replaced with two readers that each read half of
   * its rules, and a lead reader sheds its rules beyond the convention-reading part and the code
   * review rule to one or more new slice readers.
   *
   * A lead with nothing to shed is refused as a bare lead.
   *
   * @param {readonly string[]} names The slice readers and lead readers to split.
   *
   * @returns {Result<IReviewCorpusPlan, ReviewCorpusSplitError>}
   *   The plan with the readers replaced, or the error for the first reader that cannot be split.
   */
  split(names: readonly string[]): Result<IReviewCorpusPlan, ReviewCorpusSplitError>;
  /**
   * The whole corpus as one text, each rule under a heading naming its path.
   */
  readonly text: string;
}

/**
 * Defines a reader of a review corpus by its name and the agent that read under it.
 */
export interface ReviewCorpusReaderAgent {
  readonly agentId: string;
  readonly name: ReviewCorpusReaderName;
}

/**
 * Defines what the coverage of a review corpus reads of a reader's session transcript.
 */
export interface ReviewCorpusReaderTranscript {
  /**
   * The message of the agent's last hand-back, or null where it made none.
   */
  readonly handback: null | string;
  readonly isCompacted: boolean;
  /**
   * The agent's last report, or null where the transcript records none.
   */
  readonly lastReport: null | string;
  /**
   * The prompt the agent was launched with, or null where the transcript records none.
   */
  readonly openingPrompt: null | string;
  /**
   * The time the agent started, or null where the transcript records none.
   */
  readonly startedAt: null | string;
  readonly wholeFileReads: readonly string[];
}

/**
 * Defines what the coverage of a review's corpora is read from.
 */
export interface ReviewCorpusCoverageQuery {
  /**
   * The root of the checkout each reader's rule-library files are required in.
   */
  readonly checkoutRoot: string;
  /**
   * The corpora the review wrote as chunk files, each read from its plan file.
   */
  readonly corpora: readonly ReviewCorpusKind[];
  /**
   * The directory the review wrote its chunk files and plan files to.
   */
  readonly directory: string;
  /**
   * The directory Claude Code files session transcripts under.
   */
  readonly projectsDirectory: string;
  /**
   * The number of the pull request under review.
   */
  readonly pullRequest: number;
  readonly readers: readonly ReviewCorpusReaderAgent[];
  /**
   * The ids of the sessions the readers ran in.
   */
  readonly sessionIds: readonly string[];
}

/**
 * Defines a reader of a review corpus together with its agent's transcript.
 */
export interface ReviewCorpusCoverageReader extends ReviewCorpusReaderAgent {
  /**
   * The agent's transcript, joined across every copy the session holds of it, or null where the
   * session holds none.
   */
  readonly transcript: null | ReviewCorpusReaderTranscript;
}

/**
 * Defines a review corpus plan as its plan file stores it, with the time that file was written.
 */
export interface ReviewCorpusWrittenPlan extends ReviewCorpusPlanRecord {
  /**
   * The time the plan file was last modified, as an ISO timestamp.
   */
  readonly writtenAt: string;
}

/**
 * Defines the plan file already written to a directory, from which a rewritten plan carries the
 * time each reader it lists unchanged was planned.
 */
export interface ReviewCorpusCarriedRecordOptions {
  readonly existing: ReviewCorpusWrittenPlan;
}

/**
 * Defines what the coverage of a review's corpora is judged from.
 */
export interface ReviewCorpusCoverageSource {
  /**
   * The directory the chunk files sit in, which a plan's file names are relative to.
   */
  readonly directory: string;
  /**
   * The plan of each corpus the review wrote as chunk files, empty where it wrote none, in which
   * case no reader is checked against a plan.
   */
  readonly plans: readonly ReviewCorpusWrittenPlan[];
  /**
   * The number of the pull request under review.
   */
  readonly pullRequest: number;
  readonly readers: readonly ReviewCorpusCoverageReader[];
}

/**
 * Defines the ways the coverage of a review's corpora can fall short.
 */
export const ReviewCorpusCoverageFindingKind = Object.freeze({
  /**
   * A reader whose context was compacted.
   */
  Compacted: 'compacted',
  /**
   * A plan's reader that no agent was named for.
   */
  MissingReader: 'missing-reader',
  /**
   * A named reader whose agent has no transcript in the session.
   */
  MissingTranscript: 'missing-transcript',
  /**
   * A named reader whose launch prompt names another pull request, or none.
   */
  OtherPullRequest: 'other-pull-request',
  /**
   * A named reader not shown to have started after the latest plan was written.
   */
  StaleReader: 'stale-reader',
  /**
   * A named reader that no plan holds.
   */
  UnplannedReader: 'unplanned-reader',
  /**
   * A chunk file its reader did not read whole.
   */
  UnreadChunk: 'unread-chunk',
} as const);

export type ReviewCorpusCoverageFindingKind =
  (typeof ReviewCorpusCoverageFindingKind)[keyof typeof ReviewCorpusCoverageFindingKind];

/**
 * Defines one shortfall in the coverage of a review's corpora, naming the reader it concerns.
 */
export type ReviewCorpusCoverageFinding =
  | {
      readonly agentId: string;
      readonly corpus: ReviewCorpusKind;
      readonly file?: never;
      readonly kind: typeof ReviewCorpusCoverageFindingKind.StaleReader;
      readonly name: ReviewCorpusReaderName;
      readonly namedPullRequest?: never;
      readonly pullRequest?: never;
      readonly startedAt: null | string;
      readonly writtenAt: string;
    }
  | {
      readonly agentId: string;
      readonly corpus?: never;
      readonly file: string;
      readonly kind: typeof ReviewCorpusCoverageFindingKind.UnreadChunk;
      readonly name: ReviewCorpusReaderName;
      readonly namedPullRequest?: never;
      readonly pullRequest?: never;
      readonly startedAt?: never;
      readonly writtenAt?: never;
    }
  | {
      readonly agentId: string;
      readonly corpus?: never;
      readonly file?: never;
      readonly kind: typeof ReviewCorpusCoverageFindingKind.OtherPullRequest;
      readonly name: ReviewCorpusReaderName;
      /**
       * The pull request the reader's launch prompt names, or null where it names none.
       */
      readonly namedPullRequest: null | number;
      /**
       * The pull request under review.
       */
      readonly pullRequest: number;
      readonly startedAt?: never;
      readonly writtenAt?: never;
    }
  | {
      readonly agentId: string;
      readonly corpus?: never;
      readonly file?: never;
      readonly kind:
        | typeof ReviewCorpusCoverageFindingKind.Compacted
        | typeof ReviewCorpusCoverageFindingKind.MissingTranscript
        | typeof ReviewCorpusCoverageFindingKind.UnplannedReader;
      readonly name: ReviewCorpusReaderName;
      readonly namedPullRequest?: never;
      readonly pullRequest?: never;
      readonly startedAt?: never;
      readonly writtenAt?: never;
    }
  | {
      readonly agentId?: never;
      readonly corpus: ReviewCorpusKind;
      readonly file?: never;
      readonly kind: typeof ReviewCorpusCoverageFindingKind.MissingReader;
      readonly name: ReviewCorpusReaderName;
      readonly namedPullRequest?: never;
      readonly pullRequest?: never;
      readonly startedAt?: never;
      readonly writtenAt?: never;
    };

/**
 * Defines the coverage of one reader of a review's corpora, beside the prompt its agent was
 * launched with and the report it handed back.
 */
export interface ReviewCorpusReaderCoverage {
  /**
   * The id of the agent named for the reader, or null where no agent was named for it.
   */
  readonly agentId: null | string;
  /**
   * The shortfalls that concern the reader, empty where it is covered.
   */
  readonly findings: readonly ReviewCorpusCoverageFinding[];
  readonly name: ReviewCorpusReaderName;
  /**
   * The opening prompt of the reader's agent, or null where no agent was named for the reader or
   * its transcript records none.
   */
  readonly prompt: null | string;
  /**
   * The message the reader's agent handed back, or null where no agent was named for the reader or
   * it only narrated without handing back.
   */
  readonly report: null | string;
}

/**
 * Defines the coverage of a review's corpora by the agents that read them.
 */
export interface IReviewCorpusCoverage {
  /**
   * Every shortfall in the coverage, empty where it is complete.
   */
  readonly findings: readonly ReviewCorpusCoverageFinding[];
  /**
   * Whether every planned reader was named, and every named reader is planned, was launched for the
   * pull request under review after it was last planned, read each chunk file assigned to it whole
   * and did not compact.
   */
  readonly isCovered: boolean;
  /**
   * The coverage of each planned reader, and of each named reader that no plan lists and no split
   * replaced.
   */
  readonly readers: readonly ReviewCorpusReaderCoverage[];
  /**
   * The text to print: a line for each shortfall, or one line saying the coverage is complete.
   */
  readonly report: string;
}

/**
 * Defines what a review corpus bundle selects from: the library's rules, the reading they are
 * selected for, and the options a lens selection takes.
 */
export interface ReviewCorpusBundleSource extends ReviewLensesOptions {
  /**
   * The rules of the library the bundle selects from.
   */
  readonly entries: readonly ILibraryRule[];
  readonly reading: ReviewReading;
}

/**
 * Defines what a corpus of a review corpus bundle is planned against beyond its rules.
 */
export interface ReviewCorpusPlanOptions {
  /**
   * The files in the order a cut removes them, lowest risk first, or absent where the caller has
   * none.
   */
  readonly cutOrder?: readonly string[];
  /**
   * The size of the diff alone in bytes.
   */
  readonly diffBytes: number;
  /**
   * The bytes of diff each file takes, keyed by path.
   */
  readonly diffs: ReadonlyMap<string, number>;
  /**
   * The most readers a rules plan may list.
   */
  readonly readerLimit: number;
  /**
   * The root of the checkout under review.
   */
  readonly root: string;
}

/**
 * Defines what one reader's reading is resolved from in a review's file classification.
 */
export interface ReviewCorpusClassifiedReadingSource {
  readonly classifications: IReviewFileClassifications;
  /**
   * The corpus the reading is for, whose check names the test files the tests reader reads.
   */
  readonly corpus: ReviewCorpusKind;
  /**
   * The paths the classification is narrowed to, or undefined to read it whole.
   */
  readonly range: readonly string[] | undefined;
  readonly reader: ReviewReader;
}

/**
 * Defines a file a review corpus plan writes, a chunk file or its plan file, by its name and its
 * text.
 */
export interface ReviewCorpusWrittenFile {
  readonly name: string;
  readonly text: string;
}
