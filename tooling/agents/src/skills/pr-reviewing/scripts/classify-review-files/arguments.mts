import {
  ArgumentsError,
  ArgumentsErrorKind,
  Command,
  InvalidArgumentError,
  Option,
} from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import { LensesModes } from '@tooling/monorepo/model';

import type { ClassifyReviewFilesArguments } from './types.mts';

import {
  SelectionFlag,
  selectionNamesOf,
  selectionOperandOf,
  SelectionOptionDescriptions,
} from '../../../../rules/selection-options.mts';
import {
  CheckOptionDescriptions,
  parseChecks,
  parseSwitch,
  parseTests,
  runOfChecks,
} from '../../check-options.mts';

import { ByteCountPattern } from './constants.mts';

const parseByteCount = (value: string): number => {
  if (!ByteCountPattern.test(value)) {
    throw new InvalidArgumentError('it is a whole number of bytes');
  }
  return Number(value);
};

const ClassifyReviewFilesCommand = Command.named('classify-review-files')
  .requiredOption('--base <sha>', 'the base commit of the range the review reads')
  .requiredOption('--head <sha>', 'the head commit of the range the review reads')
  .requiredOption('--out <dir>', 'the directory the classification files are written to')
  .option('--checks <list>', CheckOptionDescriptions.checks, parseChecks)
  .option('--tests <spec>', CheckOptionDescriptions.tests, parseTests)
  .addOption(new Option('--lenses <mode>', CheckOptionDescriptions.lenses).choices(LensesModes))
  .option('--refutation <on|off>', CheckOptionDescriptions.refutation, parseSwitch)
  .option(
    '--cut-file <path>',
    'a file of paths, one per line, that were cut from the review to fit its size ceiling',
  )
  .option(
    '--delta-file <path>',
    'a file of paths, one per line, that are the only changed files in scope of the review',
  )
  .option(
    '--propose-cut <path>',
    'the file the proposed cut is written to, one path per line, lowest risk first, to pass to ' +
      '--cut-file',
  )
  .option(
    '--fit-bytes <bytes>',
    'the diff size, in bytes, the proposed cut aims at in place of what the reader ceiling admits',
    parseByteCount,
  )
  .option(
    '--pass-file <path>',
    'the review passes record, read where it exists to review the paths the last pass cut, and ' +
      'written with this pass appended',
  )
  .option('--fall-back', CheckOptionDescriptions.fallBack)
  .option(
    `${SelectionFlag.Include} <codes>`,
    SelectionOptionDescriptions[SelectionFlag.Include],
    selectionOperandOf,
  )
  .option(
    `${SelectionFlag.Exclude} <codes>`,
    SelectionOptionDescriptions[SelectionFlag.Exclude],
    selectionOperandOf,
  )
  .option(
    `${SelectionFlag.Preset} <names>`,
    SelectionOptionDescriptions[SelectionFlag.Preset],
    selectionOperandOf,
  );

/**
 * Parses the classify-review-files command line, refusing `--fit-bytes` passed without
 * `--propose-cut` and a selection flag that is repeated or empty.
 */
export const parseClassifyReviewFilesArguments = (
  argv: readonly string[],
): Result<ClassifyReviewFilesArguments, ArgumentsError> => {
  const { data, error } = ClassifyReviewFilesCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  if (data.options.fitBytes !== undefined && data.options.proposeCut === undefined) {
    return {
      error: new ArgumentsError({
        detail: '--fit-bytes sizes a proposed cut, so it is passed with --propose-cut',
        kind: ArgumentsErrorKind.Invalid,
      }),
    };
  }
  const exclude = selectionNamesOf(SelectionFlag.Exclude, data.options.exclude);
  const include = selectionNamesOf(SelectionFlag.Include, data.options.include);
  const presets = selectionNamesOf(SelectionFlag.Preset, data.options.preset);
  const refused = [exclude, include, presets].find(read => read.error !== undefined);
  if (refused?.error !== undefined) {
    return {
      error: new ArgumentsError({ detail: refused.error, kind: ArgumentsErrorKind.Invalid }),
    };
  }
  return {
    data: {
      base: data.options.base,
      choices: {
        mode: data.options.lenses,
        refutation: data.options.refutation,
        run: data.options.checks === undefined ? undefined : runOfChecks(data.options.checks),
        tests: data.options.tests,
      },
      cutFile: data.options.cutFile,
      cutProposal:
        data.options.proposeCut === undefined
          ? undefined
          : { fitBytes: data.options.fitBytes, path: data.options.proposeCut },
      deltaFile: data.options.deltaFile,
      fallBack: data.options.fallBack === true,
      head: data.options.head,
      out: data.options.out,
      passFile: data.options.passFile,
      selection: {
        ...(exclude.names === undefined ? {} : { exclude: exclude.names }),
        ...(include.names === undefined ? {} : { include: include.names }),
        ...(presets.names === undefined ? {} : { presets: presets.names }),
      },
    },
  };
};
