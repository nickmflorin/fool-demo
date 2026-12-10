import {
  ArgumentsError,
  ArgumentsErrorKind,
  commaList,
  Command,
  InvalidArgumentError,
} from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';

import type { WriteReviewSelectionArguments } from './types.mts';

import { StdinPath } from './constants.mts';

const selectionListOf = (
  value: string,
  previous: readonly string[] | undefined,
): readonly string[] => {
  if (previous !== undefined) {
    throw new InvalidArgumentError('It takes one comma-separated list, and is named once.');
  }
  if (value.startsWith('-')) {
    throw new InvalidArgumentError('It takes a comma-separated list, and a flag was given.');
  }
  const names = commaList(value);
  if (names.length === 0) {
    throw new InvalidArgumentError('It takes a comma-separated list, and it is empty.');
  }
  return names;
};

const WriteReviewSelectionCommand = Command.named('write-review-selection')
  .option(
    '--changed-files <path>',
    'the changed-file list the review bundled its rules for, one path per line, or - for stdin',
  )
  .option(
    '--classification <path>',
    'the classification.json the review bundled its rules for, in place of --changed-files',
  )
  .option(
    '--none',
    'write the empty selection of a review whose rules check is off, in place of a file list',
  )
  .requiredOption(
    '--output-file <path>',
    'the file the selection is written to, for submit-review --selection-file',
  )
  .option(
    '--include <codes>',
    'the comma-separated classification tags the review bundle was given with --include',
    selectionListOf,
  )
  .option(
    '--exclude <codes>',
    'the comma-separated classification tags the review bundle was given with --exclude',
    selectionListOf,
  )
  .option(
    '--preset <names>',
    'the comma-separated pr-workflow.config.mts presets the review bundle was given with --preset',
    selectionListOf,
  );

/**
 * Parses the write-review-selection command line, which names the reviewed files with a
 * changed-file list or a classification, or takes `--none` in place of both for a review whose
 * rules check is off.
 */
export const parseWriteReviewSelectionArguments = (
  argv: readonly string[],
): Result<WriteReviewSelectionArguments, ArgumentsError> => {
  const { data, error } = WriteReviewSelectionCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  if (data.options.outputFile === StdinPath) {
    return {
      error: new ArgumentsError({
        detail: '--output-file names a file, never standard output.',
        kind: ArgumentsErrorKind.Invalid,
      }),
    };
  }
  const listed = {
    exclude: data.options.exclude,
    include: data.options.include,
    outputFile: data.options.outputFile,
    presets: data.options.preset,
  };
  if (data.options.none === true) {
    const named = Object.entries({
      '--changed-files': data.options.changedFiles,
      '--classification': data.options.classification,
      '--exclude': data.options.exclude,
      '--include': data.options.include,
      '--preset': data.options.preset,
    }).flatMap(([flag, value]) => (value === undefined ? [] : [flag]));
    if (named.length > 0) {
      return {
        error: new ArgumentsError({
          detail: `--none loads no rules and cannot be given with ${named.join(', ')}.`,
          kind: ArgumentsErrorKind.Invalid,
        }),
      };
    }
    return { data: { ...listed, none: true } };
  }
  if (data.options.classification === undefined) {
    return data.options.changedFiles === undefined
      ? {
          error: new ArgumentsError({
            detail: 'name the reviewed files with --changed-files or --classification.',
            kind: ArgumentsErrorKind.Invalid,
          }),
        }
      : { data: { ...listed, changedFiles: data.options.changedFiles } };
  }
  if (data.options.changedFiles !== undefined) {
    return {
      error: new ArgumentsError({
        detail: '--changed-files and --classification are alternatives; name one.',
        kind: ArgumentsErrorKind.Invalid,
      }),
    };
  }
  return { data: { ...listed, classification: data.options.classification } };
};
