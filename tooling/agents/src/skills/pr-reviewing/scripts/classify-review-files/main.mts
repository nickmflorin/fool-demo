import { join } from 'node:path';

import { ArgumentsError, ArgumentsErrorKind, exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import type { Result } from '@tooling/lib/errors';
import type { ReviewRulesFit } from '@tooling/monorepo/model';
import {
  ReviewBundledCorpora,
  ReviewCorpusPreparation,
  ReviewFileListing,
  ReviewPasses,
} from '@tooling/monorepo/model';

import type { ClassificationOutputError } from './errors.mts';
import type {
  ClassifyReviewFilesArguments,
  ClassifyReviewFilesCutProposal,
  ClassifyReviewFilesEnvironment,
  CutProposalOutput,
  ProposalLinesOfOptions,
  RecordPassOfOptions,
  RulesFitOfOptions,
} from './types.mts';

import { parseClassifyReviewFilesArguments } from './arguments.mts';
import { ExitStatus, UsageReporter } from './constants.mts';

const failed = (message: string): ExitStatus => {
  stdout.error(`classify-review-files: ${message}`);
  return ExitStatus.Failed;
};

const listedPathsOf = (
  listFile: string | undefined,
  readText: ClassifyReviewFilesEnvironment['readText'],
): Result<Set<string> | undefined, Error> => {
  if (listFile === undefined) {
    return { data: undefined };
  }
  const { data, error } = readText(listFile);
  if (error !== undefined) {
    return { error };
  }
  return { data: new Set(ReviewFileListing.of(data).paths) };
};

const rulesFitOf = ({
  checks,
  classified,
  presetTable,
  root,
  selection,
}: RulesFitOfOptions): Result<ReviewRulesFit | undefined, Error> => {
  const selected = ReviewCorpusPreparation.selectedRulesOf({
    checkout: root,
    libraryRoot: root,
    presetTable,
    reviewedPaths: classified.classifications.reviewedPaths,
    selection,
  });
  if (selected.error !== undefined) {
    return { error: selected.error };
  }
  return {
    data:
      ReviewBundledCorpora.mainRulesFit({
        checks,
        classified,
        entries: selected.data.entries,
        libraryRoot: root,
        selection: selected.data.selection,
      }) ?? undefined,
  };
};

const proposalLinesOf = (
  request: ClassifyReviewFilesCutProposal | undefined,
  { diffSizes, fits, writeText }: ProposalLinesOfOptions,
): Result<CutProposalOutput, ClassificationOutputError> => {
  if (request === undefined) {
    return { data: { lines: [], paths: [], readerFits: true } };
  }
  const { bytesCut, bytesLeft, paths, readerFits } = diffSizes.cutProposalFor({
    fitBytes: request.fitBytes,
    fits,
  });
  const written = writeText({
    path: request.path,
    text: paths.map(path => `${path}\n`).join(''),
  });
  if (written.error !== undefined) {
    return { error: written.error };
  }
  return {
    data: {
      lines: [
        `cut proposal: ${paths.length} paths, ${bytesCut} bytes, ${bytesLeft} left, ` +
          `written to ${request.path}`,
        ...(readerFits === false ? ['cut proposal: no cut fits the reader ceiling'] : []),
      ],
      paths,
      readerFits: readerFits !== false,
    },
  };
};

const passesOf = (
  { head, passFile }: Pick<ClassifyReviewFilesArguments, 'head' | 'passFile'>,
  resolvePath: ClassifyReviewFilesEnvironment['resolvePath'],
): Result<ReviewPasses | undefined, Error> => {
  if (passFile === undefined) {
    return { data: undefined };
  }
  return ReviewPasses.readOrStartFor(resolvePath(passFile), head);
};

const recordPassOf = (
  passes: ReviewPasses | undefined,
  { classified, cut, writeText }: RecordPassOfOptions,
): Result<readonly string[], ClassificationOutputError> => {
  if (passes === undefined) {
    return { data: [] };
  }
  const next = passes.withNextPass({
    cut,
    reviewable: classified.classifications.reviewablePaths,
  });
  const written = writeText({ path: next.path, text: next.text });
  if (written.error !== undefined) {
    return { error: written.error };
  }
  const coveredCount = next.covered.size - passes.covered.size;
  const left = next.isCapped
    ? `leaves ${new Set(cut).size} unreviewed, as no further pass starts`
    : `leaves ${new Set(cut).size} for the next`;
  return {
    data: [
      `review passes: pass ${passes.nextPassNumber} covers ${coveredCount} paths and ${left}, ` +
        `recorded in ${next.path}`,
    ],
  };
};

/**
 * Classifies the files a review's range changed under the review config, the checks it resolves
 * and the paths `--cut-file` and `--delta-file` list, writes the output files to `--out`, and
 * writes a proposed cut to the file `--propose-cut` names where one is asked for. It records one
 * {@link ReviewClassificationEvent} naming which readers are due, prints the summary with the
 * largest diffs, the settings that fell back and the proposed cut, and returns the exit status.
 *
 * The run fails where a file `--cut-file` or `--delta-file` names cannot be read, where the passes
 * record cannot be read or was recorded at another head, where the rule selection a cut proposal is
 * sized against does not resolve, where the classification fails, or where an output file or the
 * proposal file cannot be written.
 *
 * `--propose-cut` aims its first proposal at what the reader ceiling admits, applies the proposal
 * to the classification it writes, and prints one extra line where no cut fits.
 *
 * `--pass-file` runs the review in passes. A missing record is a first pass, and a later pass
 * classifies only the paths the last pass cut. Each pass is appended to the record, except one
 * whose proposal finds no cut that fits. A capped or complete record starts no pass, writes no
 * output file, and prints either that every path is covered or each uncovered path as
 * `not reviewed: <path>`.
 *
 * Every output file is written on every successful run that starts a pass, a check that reads no
 * test file included:
 * the code files' list and diff, a test-file list and a test diff for each check, the left-out
 * list, the summary, the classification, and the resolved checks with the settings that fell back.
 * The summary file carries neither the largest diffs line nor the proposed cut, which are printed
 * alone.
 */
export const main = async (
  argv: readonly string[],
  {
    classify,
    loadConfig,
    readText,
    recordClassification,
    resolvePath,
    root,
    writeText,
  }: ClassifyReviewFilesEnvironment,
): Promise<ExitStatus | ReturnType<typeof exitStatusOf>> => {
  const { data, error } = parseClassifyReviewFilesArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, UsageReporter);
  }
  const loaded = await loadConfig();
  if (loaded.error !== undefined) {
    return failed(loaded.error.message);
  }
  for (const { cause, message } of loaded.data.warnings) {
    stdout.warn(message, { cause });
  }
  if (!data.fallBack) {
    const unresolved = loaded.data.checks.unresolvedDetailFor(data.choices);
    if (unresolved !== null) {
      return exitStatusOf(
        new ArgumentsError({ detail: unresolved, kind: ArgumentsErrorKind.Invalid }),
        UsageReporter,
      );
    }
  }
  const cut = listedPathsOf(data.cutFile, readText);
  if (cut.error !== undefined) {
    return failed(cut.error.message);
  }
  const delta = listedPathsOf(data.deltaFile, readText);
  if (delta.error !== undefined) {
    return failed(delta.error.message);
  }
  const passes = passesOf(data, resolvePath);
  if (passes.error !== undefined) {
    return failed(passes.error.message);
  }
  const checks = loaded.data.checks.fallbackFor(data.choices);
  const classified = classify({
    checks,
    config: loaded.data.config,
    cut: cut.data,
    delta: delta.data,
    only: passes.data?.hasNextPass === true ? new Set(passes.data.nextPaths) : undefined,
    range: { from: data.base, to: data.head },
  });
  if (classified.error !== undefined) {
    return failed(classified.error.message);
  }
  if (passes.data?.isFinished === true) {
    stdout.write(
      passes.data
        .finishedLinesFor(classified.data.classifications.reviewablePaths)
        .map(line => `${line}\n`)
        .join(''),
      { trailingNewline: false },
    );
    return ExitStatus.Succeeded;
  }
  const fit =
    data.cutProposal === undefined
      ? { data: undefined }
      : rulesFitOf({
          checks,
          classified: classified.data,
          presetTable: loaded.data.config.presets,
          root,
          selection: data.selection,
        });
  if (fit.error !== undefined) {
    return failed(fit.error.message);
  }
  const proposed = proposalLinesOf(data.cutProposal, {
    diffSizes: classified.data.diffSizes,
    fits: fit.data,
    writeText,
  });
  if (proposed.error !== undefined) {
    return failed(proposed.error.message);
  }
  const appliedCut = new Set([...(cut.data ?? []), ...proposed.data.paths]);
  const applied =
    proposed.data.paths.length === 0
      ? classified
      : classify({
          checks,
          config: loaded.data.config,
          cut: appliedCut,
          delta: delta.data,
          only: passes.data?.hasNextPass === true ? new Set(passes.data.nextPaths) : undefined,
          range: { from: data.base, to: data.head },
        });
  if (applied.error !== undefined) {
    return failed(applied.error.message);
  }
  const unwritten = [
    ...applied.data.classificationFiles,
    loaded.data.checks.gridFileFor(data.choices),
  ]
    .map(({ name, text }) => writeText({ path: join(data.out, name), text }))
    .find(written => written.error !== undefined);
  if (unwritten?.error !== undefined) {
    return failed(unwritten.error.message);
  }
  const passed =
    proposed.data.readerFits || passes.data === undefined
      ? recordPassOf(passes.data, {
          classified: applied.data,
          cut: [...appliedCut],
          writeText,
        })
      : { data: ['review passes: no pass recorded, as no cut fits the reader ceiling'] };
  if (passed.error !== undefined) {
    return failed(passed.error.message);
  }
  recordClassification(applied.data.classifications.readersDueEvent);
  stdout.write(
    [
      ...applied.data.classifications.summaryLines,
      ...applied.data.diffSizes.summaryLines,
      ...loaded.data.checks.fellBackLinesFor(data.choices),
      ...proposed.data.lines,
      ...passed.data,
    ]
      .map(line => `${line}\n`)
      .join(''),
    { trailingNewline: false },
  );
  return ExitStatus.Succeeded;
};
