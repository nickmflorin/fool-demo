import {
  ArgumentsError,
  ArgumentsErrorKind,
  Command,
  InvalidArgumentError,
} from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import { PartStatus } from '@tooling/monorepo/config/pull-requests/composition';

import type { PartStatusChoice } from './constants.mts';
import type { ComposePartArgument, ComposeReviewArguments } from './types.mts';

import { PartStatusChoices, StdinPath } from './constants.mts';

interface PartArgumentOptions {
  readonly file: string | undefined;
  readonly flag: string;
  readonly status: PartStatusChoice | undefined;
}

const PositiveIntegerPattern = /^[1-9]\d*$/;

const pullRequestOf = (value: string): number => {
  if (!PositiveIntegerPattern.test(value)) {
    throw new InvalidArgumentError('expected a positive integer.');
  }
  return Number(value);
};

const PartStatusList = PartStatusChoices.join(', ');

const partStatusOf = (value: string): PartStatusChoice => {
  const status = PartStatusChoices.find(candidate => candidate === value);
  if (status === undefined) {
    throw new InvalidArgumentError(`expected one of ${PartStatusList}.`);
  }
  return status;
};

const ComposeReviewCommand = Command.named('compose-review')
  .requiredOption(
    '--pull-request <number>',
    'the pull request whose review is composed',
    pullRequestOf,
  )
  .requiredOption(
    '--output-file <path>',
    'the file the composed feedback items are written to, for submit-review --items-file',
  )
  .option('--rules-file <path>', 'a JSON file holding the rules part, or - for stdin')
  .option('--lenses-file <path>', 'a JSON file holding the lens part, or - for stdin')
  .option(
    '--correctness-file <path>',
    'a JSON file holding the correctness part as typed drafts, or - for stdin',
  )
  .option('--rules-status <status>', `how the rules part ended: ${PartStatusList}`, partStatusOf)
  .option('--lenses-status <status>', `how the lens part ended: ${PartStatusList}`, partStatusOf)
  .option(
    '--correctness-status <status>',
    `how the correctness part ended: ${PartStatusList}`,
    partStatusOf,
  )
  .option(
    '--requested-file <path>',
    'a JSON file holding typed drafts the developer asked for directly, or - for stdin',
  )
  .option('--defects-source <name>', 'the source that filled the correctness part')
  .option(
    '--lead-file <path>',
    "a markdown file holding the review's lead section, or - for stdin",
  );

const invalid = (detail: string): Result<never, ArgumentsError> => ({
  error: new ArgumentsError({ detail, kind: ArgumentsErrorKind.Invalid }),
});

const partOf = ({
  file,
  flag,
  status,
}: PartArgumentOptions): Result<ComposePartArgument, ArgumentsError> => {
  const resolved = status ?? (file === undefined ? PartStatus.TurnedOff : PartStatus.Returned);
  switch (resolved) {
    case PartStatus.Failed:
    case PartStatus.TurnedOff:
      return { data: file === undefined ? { status: resolved } : { file, status: resolved } };
    case PartStatus.Returned:
      return file === undefined
        ? invalid(`--${flag}-status returned needs --${flag}-file.`)
        : { data: { file, status: resolved } };
  }
};

/**
 * Parses the compose-review command line into one argument set per part, with the files the
 * requested drafts and the review's lead section are read from.
 */
export const parseComposeReviewArguments = (
  argv: readonly string[],
): Result<ComposeReviewArguments, ArgumentsError> => {
  const { data, error } = ComposeReviewCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  if (data.options.outputFile === StdinPath) {
    return invalid('--output-file names a file, never standard output.');
  }
  if (
    [
      data.options.rulesFile,
      data.options.lensesFile,
      data.options.correctnessFile,
      data.options.requestedFile,
      data.options.leadFile,
    ].filter(file => file === StdinPath).length > 1
  ) {
    return invalid('only one of the part files can read stdin.');
  }
  const rules = partOf({
    file: data.options.rulesFile,
    flag: 'rules',
    status: data.options.rulesStatus,
  });
  if (rules.error !== undefined) {
    return { error: rules.error };
  }
  const lenses = partOf({
    file: data.options.lensesFile,
    flag: 'lenses',
    status: data.options.lensesStatus,
  });
  if (lenses.error !== undefined) {
    return { error: lenses.error };
  }
  const correctness = partOf({
    file: data.options.correctnessFile,
    flag: 'correctness',
    status: data.options.correctnessStatus,
  });
  if (correctness.error !== undefined) {
    return { error: correctness.error };
  }
  return {
    data: {
      correctness: correctness.data,
      defectsSource: data.options.defectsSource ?? null,
      leadFile: data.options.leadFile ?? null,
      lenses: lenses.data,
      outputFile: data.options.outputFile,
      pullRequest: data.options.pullRequest,
      requestedFile: data.options.requestedFile ?? null,
      rules: rules.data,
    },
  };
};
