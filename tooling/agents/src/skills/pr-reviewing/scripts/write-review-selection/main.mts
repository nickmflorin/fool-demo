import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import {
  ReviewConfigFile,
  ReviewCorpusReading,
  ReviewFileListing,
  ReviewRuleSelection,
} from '@tooling/monorepo/model';

import type { ReviewedPathsRead, WriteReviewSelectionEnvironment } from './types.mts';

import { parseWriteReviewSelectionArguments } from './arguments.mts';
import { ExitStatus } from './constants.mts';

const failed = (message: string): ExitStatus => {
  stdout.error(`write-review-selection: ${message}`);
  return ExitStatus.Failed;
};

const listedPathsOf = (
  path: string,
  readText: WriteReviewSelectionEnvironment['readText'],
): ReviewedPathsRead => {
  const listed = readText(path);
  if (listed.error !== undefined) {
    return { error: listed.error.message };
  }
  const reading = ReviewCorpusReading.listed(ReviewFileListing.of(listed.data).paths);
  if (reading.error !== undefined) {
    return { error: 'the changed-file list names no path, so no rules can be selected.' };
  }
  return { paths: reading.data.reading.paths };
};

const classifiedPathsOf = (
  path: string,
  readClassification: WriteReviewSelectionEnvironment['readClassification'],
): ReviewedPathsRead => {
  const classified = readClassification(path);
  if (classified.error !== undefined) {
    return { error: classified.error.message };
  }
  if (!classified.data.hasReviewable) {
    return { error: 'the classification holds no file to review, so no rules can be selected.' };
  }
  return { paths: classified.data.reviewedPaths };
};

interface WrittenStatusOfOptions {
  readonly outputFile: string;
  readonly writeText: WriteReviewSelectionEnvironment['writeText'];
}

const writtenStatusOf = (
  selection: ReviewRuleSelection,
  { outputFile, writeText }: WrittenStatusOfOptions,
): ExitStatus => {
  const written = writeText({ path: outputFile, text: selection.provenanceText });
  if (written.error !== undefined) {
    return failed(written.error.message);
  }
  stdout.write(selection.writtenReportFor(written.data));
  return ExitStatus.Succeeded;
};

/**
 * Resolves the rules a review loads for the changed files, listed or classified, and the selection
 * flags it was bundled with, or the empty selection under `--none`, writes their provenance to
 * `--output-file` for `submit-review --selection-file`, and returns the exit status.
 */
export const main = async (
  argv: readonly string[],
  {
    entries,
    loadPresets,
    readClassification,
    readText,
    writeText,
  }: WriteReviewSelectionEnvironment,
): Promise<ExitStatus | ReturnType<typeof exitStatusOf>> => {
  const { data, error } = parseWriteReviewSelectionArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  if (data.none === true) {
    return writtenStatusOf(ReviewRuleSelection.none(), {
      outputFile: data.outputFile,
      writeText,
    });
  }
  const reviewed =
    data.classification === undefined
      ? listedPathsOf(data.changedFiles, readText)
      : classifiedPathsOf(data.classification, readClassification);
  if (reviewed.error !== undefined) {
    return failed(reviewed.error);
  }
  const loaded = await ReviewConfigFile.presetsFor(data.presets, loadPresets);
  if (loaded.error !== undefined) {
    return failed(loaded.error.message);
  }
  for (const { cause, message } of loaded.data.warnings) {
    stdout.warn(message, { cause });
  }
  const selection = ReviewRuleSelection.resolve({
    entries: entries(),
    input: {
      exclude: data.exclude,
      include: data.include,
      presets: data.presets,
      presetTable: loaded.data.config.presets,
    },
    paths: reviewed.paths,
  });
  if (selection.error !== undefined) {
    return failed(selection.error.message);
  }
  return writtenStatusOf(selection.data, { outputFile: data.outputFile, writeText });
};
