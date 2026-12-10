import { readFileSync } from 'node:fs';

import { ArgumentsErrorKind } from '@larder/node-lib/cli';
import type {
  FileError,
  FileNotFoundError,
  Result,
  UnreadableFileError,
} from '@tooling/lib/errors';
import { ReviewReader } from '@tooling/monorepo/config/review-selection';
import { ReviewCorpusKind } from '@tooling/monorepo/config/rules';
import type {
  IReviewFileClassifications,
  JsonFileModelError,
  ReviewConfigWarning,
  ReviewPresetsLoad,
  ReviewRulesOptions,
} from '@tooling/monorepo/model';
import {
  libraryEntries,
  Repository,
  ReviewConfigFile,
  ReviewCorpusBundle,
  ReviewCorpusReading,
  ReviewCorpusRun,
  ReviewFileClassifications,
  ReviewFileListing,
  ReviewRuleSelection,
  UnifiedDiff,
} from '@tooling/monorepo/model';

import type { BundleCommandOutcome } from './report.mts';

import { loadCheckoutReviewPresets } from '../../review-presets.mts';
import { SelectionFlag, selectionNamesOf } from '../../selection-options.mts';

import { BundleCommand, chunkIndexOf, Usage } from './arguments.mts';
import { outcomeOf } from './report.mts';

export type { BundleCommandOutcome } from './report.mts';

interface SelectionLists {
  readonly exclude: readonly string[] | undefined;
  readonly include: readonly string[] | undefined;
  readonly presets: readonly string[] | undefined;
}

type ResolvedSelection =
  | { readonly error: string; readonly selection?: never; readonly warnings?: never }
  | {
      readonly error?: never;
      readonly selection: ReviewRulesOptions['selection'];
      readonly warnings: readonly ReviewConfigWarning[];
    };

const resolveSelection = async (
  { exclude, include, presets }: SelectionLists,
  loadPresets: ReviewPresetsLoad<FileError>,
): Promise<ResolvedSelection> => {
  const loaded = await ReviewConfigFile.presetsFor(presets, loadPresets);
  if (loaded.error !== undefined) {
    return { error: `rule-bundle: ${loaded.error.message}` };
  }
  const resolved = ReviewRuleSelection.selectionOf({
    exclude,
    include,
    presets,
    presetTable: loaded.data.config.presets,
  });
  return resolved.error === undefined
    ? { selection: resolved.data, warnings: loaded.data.warnings }
    : {
        error: [
          `rule-bundle: ${resolved.error.message}`,
          ...loaded.data.warnings.map(({ message }) => message),
        ].join('\n'),
      };
};

type BundleCommandRefusal = Extract<BundleCommandOutcome, { readonly error: string }>;

type ReadingResolution =
  | {
      readonly classifications?: IReviewFileClassifications;
      readonly reading: ReviewCorpusReading;
      readonly refusal?: never;
    }
  | {
      readonly classifications?: never;
      readonly reading?: never;
      readonly refusal: BundleCommandRefusal;
    };

type ClassificationReader = (
  path: string,
) => Result<IReviewFileClassifications, JsonFileModelError>;

interface ReadingSource {
  readonly classification: string | undefined;
  readonly corpus: ReviewCorpusKind;
  readonly operands: readonly string[];
  readonly rangeFiles: string | undefined;
  readonly readClassification: ClassificationReader;
  readonly reader: ReviewReader;
  readonly readRangeFiles: (path: string) => string;
  readonly readStdin: () => string;
}

const refusalOf = (error: string): { readonly refusal: BundleCommandRefusal } => ({
  refusal: { error, isUsage: false },
});

const rangeOf = ({
  rangeFiles,
  readRangeFiles,
}: Pick<ReadingSource, 'rangeFiles' | 'readRangeFiles'>): Result<
  readonly string[] | undefined,
  FileNotFoundError | UnreadableFileError
> => {
  if (rangeFiles === undefined) {
    return { data: undefined };
  }
  const listing = ReviewFileListing.read(rangeFiles, readRangeFiles);
  return listing.error === undefined ? { data: listing.data.paths } : { error: listing.error };
};

const readingResolutionOf = (reading: Result<ReviewCorpusReading, Error>): ReadingResolution =>
  reading.error === undefined
    ? { reading: reading.data }
    : refusalOf(`rule-bundle: ${reading.error.message}`);

/**
 * Resolves the reading of a changed-file list given on the command line or, through `-`, on stdin.
 *
 * A list from stdin mixed with paths is refused rather than resolved either way: reading stdin
 * alone drops the paths and selects too few rules with no error, and reading both selects for a
 * union the caller never listed.
 */
const listedReadingOf = (
  operands: readonly string[],
  readStdin: () => string,
): ReadingResolution => {
  if (operands.length === 0) {
    return { refusal: { error: Usage, isUsage: true } };
  }
  const readsStdin = operands.includes('-');
  if (readsStdin && operands.length > 1) {
    return refusalOf(
      'rule-bundle: `-` reads the changed-file list from stdin, so it cannot be combined with ' +
        'paths on the command line. Pass one or the other.',
    );
  }
  return readingResolutionOf(
    ReviewCorpusReading.listed(readsStdin ? ReviewFileListing.of(readStdin()).paths : operands),
  );
};

const classifiedReadingOf = (
  path: string,
  {
    corpus,
    operands,
    readClassification,
    reader,
    ...range
  }: Omit<ReadingSource, 'classification' | 'readStdin'>,
): ReadingResolution => {
  if (operands.length > 0) {
    return refusalOf(
      'rule-bundle: --classification names the reviewed files, so it cannot be combined with ' +
        'paths or `-`.',
    );
  }
  const classified = readClassification(path);
  if (classified.error !== undefined) {
    return refusalOf(`rule-bundle: ${classified.error.message}`);
  }
  const listed = rangeOf(range);
  if (listed.error !== undefined) {
    return refusalOf(`rule-bundle: ${listed.error.message}`);
  }
  const narrowed =
    listed.data === undefined ? { data: classified.data } : classified.data.narrowedTo(listed.data);
  if (narrowed.error !== undefined) {
    return refusalOf(`rule-bundle: ${narrowed.error.message}`);
  }
  const resolution = readingResolutionOf(
    ReviewCorpusReading.classified({
      classifications: narrowed.data,
      corpus,
      range: undefined,
      reader,
    }),
  );
  return resolution.refusal === undefined
    ? { ...resolution, classifications: narrowed.data }
    : resolution;
};

const resolvedReadingOf = ({
  classification,
  readStdin,
  ...source
}: ReadingSource): ReadingResolution => {
  if (classification !== undefined) {
    return classifiedReadingOf(classification, source);
  }
  if (source.rangeFiles !== undefined) {
    return refusalOf(
      'rule-bundle: --range-files narrows the files of a classification, so it takes ' +
        '--classification.',
    );
  }
  switch (source.reader) {
    case ReviewReader.Main:
      return listedReadingOf(source.operands, readStdin);
    case ReviewReader.Tests:
      return refusalOf(
        'rule-bundle: --reader tests reads the test reviewer files from a classification, so it ' +
          'takes --classification.',
      );
  }
};

/**
 * Defines the environment, the readers and the preset loader a run of the command draws its input
 * from.
 */
export interface RunBundleCommandOptions {
  /**
   * The environment variables the run reads, among which `PR_WORKFLOW_LOCAL_CONFIG` names the local
   * review config file.
   */
  readonly env?: Readonly<Partial<Record<string, string>>>;
  /**
   * The loader of the review presets, in place of the checkout's own review config files.
   */
  readonly loadPresets?: ReviewPresetsLoad<FileError>;
  /**
   * The reader `--classification` draws a review's file classifications from, given the path the
   * flag names.
   */
  readonly readClassification?: ClassificationReader;
  /**
   * The reader `--diff` draws the unified diff from, given the path the flag names.
   */
  readonly readDiff?: (path: string) => string;
  /**
   * The reader `--range-files` draws its listing of one path per line from, given the path the flag
   * names.
   */
  readonly readRangeFiles?: (path: string) => string;
  /**
   * The reader `-` draws the changed-file list from.
   */
  readonly readStdin: () => string;
  /**
   * The checkout to read the corpus from.
   */
  readonly repoRoot?: string;
}

/**
 * Runs the command over its arguments, reading the changed-file list from stdin only where `-`
 * names it, and the reviewed files from a classification file only where `--classification` names
 * one, narrowed to the files `--range-files` lists where it is given. A rules plan is held to the
 * reader ceiling the classification sets for the reader, or to the full ceiling where no
 * classification is named, and each slice reader `--split` names is replaced by two before the plan
 * is printed or written. Where a classification and a diff are both given, the plan is given the
 * classification's diff-size cut order, so a refusal at the reader ceiling proposes a cut. Where
 * `--run` names a run file, the command plans one rules corpus for the pull requests the file
 * lists, held to the sum of their reader ceilings.
 *
 * @param {readonly string[]} args The arguments after the script path.
 * @param {RunBundleCommandOptions} options
 *   The environment, the readers and the preset loader the run draws its input from.
 *
 * @returns {Promise<BundleCommandOutcome>}
 *   The stream to print with the configuration warnings found beside it, which under `--help` is
 *   commander's help text, or the refusal to report.
 */
export const runBundleCommand = async (
  args: readonly string[],
  {
    env = {},
    loadPresets,
    readClassification = path => ReviewFileClassifications.read(path),
    readDiff = path => readFileSync(path, 'utf8'),
    readRangeFiles = path => readFileSync(path, 'utf8'),
    readStdin,
    repoRoot = Repository.current().root,
  }: RunBundleCommandOptions,
): Promise<BundleCommandOutcome> => {
  const refuse = (error: string): BundleCommandOutcome => ({ error, isUsage: false });

  const { data, error } = BundleCommand.parseArguments(args);
  if (error?.kind === ArgumentsErrorKind.Help) {
    return { output: error.message, warnings: [] };
  }
  if (error !== undefined) {
    return refuse(`rule-bundle: ${error.message}`);
  }

  const isListOnly = data.options.list === true;
  const isManifest = data.options.manifest === true;
  /* A modifier, not a mode: it swaps the corpus the four modes run over, so it combines with any
     of them. */
  const isFocus = data.options.focus === true;
  const isGrounded = data.options.grounded === true;

  if (isFocus && isGrounded) {
    return refuse('rule-bundle: --focus, --grounded are alternatives; name one.');
  }
  if (data.options.diff === true) {
    return refuse('rule-bundle: --diff takes the path of a unified diff file.');
  }
  if (data.options.write === true) {
    return refuse('rule-bundle: --write takes the directory the chunk files are written to.');
  }

  /* The dispatch below is an if-else chain, so two modes together would silently answer the first.
     They are refused rather than resolved: a caller who asked for a manifest and a chunk wants one
     of them, and this script cannot know which. */
  const modes = [
    isListOnly && '--list',
    isManifest && '--manifest',
    data.options.chunk !== undefined && '--chunk',
    data.options.write !== undefined && '--write',
  ]
    .filter((mode): mode is string => mode !== false)
    .join(', ');
  if (modes.includes(',')) {
    return refuse(`rule-bundle: ${modes} are alternatives; name one.`);
  }
  const chunkIndex =
    data.options.chunk === undefined ? undefined : chunkIndexOf(data.options.chunk);
  if (chunkIndex === null) {
    return refuse('rule-bundle: --chunk takes a positive integer, as the manifest lists them.');
  }

  const exclude = selectionNamesOf(SelectionFlag.Exclude, data.options.exclude);
  const include = selectionNamesOf(SelectionFlag.Include, data.options.include);
  const presets = selectionNamesOf(SelectionFlag.Preset, data.options.preset);
  const refusedRead = [exclude, include, presets].find(read => read.error !== undefined);
  if (refusedRead?.error !== undefined) {
    return refuse(`rule-bundle: ${refusedRead.error}`);
  }
  const selectionLists = { exclude: exclude.names, include: include.names, presets: presets.names };
  const presetsLoader = loadPresets ?? (() => loadCheckoutReviewPresets({ env, root: repoRoot }));
  const outcomeOptions = {
    chunkIndex,
    isListOnly,
    isManifest,
    split: data.options.split ?? [],
    write: data.options.write,
  };

  if (data.options.run !== undefined) {
    const conflicts = [
      isFocus && '--focus',
      isGrounded && '--grounded',
      data.options.diff !== undefined && '--diff',
      data.options.classification !== undefined && '--classification',
      data.options.rangeFiles !== undefined && '--range-files',
      data.positionals[0].length > 0 && 'paths',
    ]
      .filter((conflict): conflict is string => conflict !== false)
      .join(', ');
    if (conflicts !== '') {
      return refuse(
        `rule-bundle: --run names the pull requests and their files, so it takes no ${conflicts}.`,
      );
    }
    const resolvedRun = await resolveSelection(selectionLists, presetsLoader);
    if (resolvedRun.error !== undefined) {
      return refuse(resolvedRun.error);
    }
    const run = ReviewCorpusRun.read({
      library: libraryEntries(repoRoot),
      path: data.options.run,
      reader: data.options.reader,
      root: repoRoot,
      selection: resolvedRun.selection,
    });
    if (run.error !== undefined) {
      return refuse(`rule-bundle: ${run.error.message}`);
    }
    return outcomeOf(run.data.plan, { ...outcomeOptions, warnings: resolvedRun.warnings });
  }

  const corpus = isGrounded
    ? ReviewCorpusKind.Grounded
    : isFocus
      ? ReviewCorpusKind.Focus
      : ReviewCorpusKind.Rules;
  const { classifications, reading, refusal } = resolvedReadingOf({
    classification: data.options.classification,
    corpus,
    operands: data.positionals[0],
    rangeFiles: data.options.rangeFiles,
    readClassification,
    reader: data.options.reader,
    readRangeFiles,
    readStdin,
  });
  if (refusal !== undefined) {
    return refusal;
  }

  let diff: string | undefined;
  if (data.options.diff !== undefined) {
    try {
      diff = readDiff(data.options.diff);
    } catch {
      return refuse(`rule-bundle: cannot read the --diff file ${data.options.diff}`);
    }
  }

  const resolved = await resolveSelection(selectionLists, presetsLoader);
  if (resolved.error !== undefined) {
    return refuse(resolved.error);
  }
  const unifiedDiff = diff === undefined ? undefined : UnifiedDiff.of(diff);
  return outcomeOf(
    ReviewCorpusBundle.of({
      addedText: unifiedDiff?.addedText,
      entries: libraryEntries(repoRoot),
      reading: reading.reading,
      selection: resolved.selection,
    }).planFor(corpus, {
      cutOrder:
        unifiedDiff === undefined ? undefined : classifications?.diffSizesOf(unifiedDiff).cutOrder,
      diffBytes: diff === undefined ? 0 : Buffer.byteLength(diff),
      diffs: unifiedDiff === undefined ? new Map() : unifiedDiff.bytesByPath,
      readerLimit: reading.readerLimit,
      root: repoRoot,
    }),
    { ...outcomeOptions, warnings: resolved.warnings },
  );
};
