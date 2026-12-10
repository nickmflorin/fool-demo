import { ArgumentsError, ArgumentsErrorKind } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import { positiveIntegerOf } from '@tooling/lib/integers';
import type { ReviewCheckChoices } from '@tooling/monorepo/model';
import { ReviewRunChoices } from '@tooling/monorepo/model';

import type { PrepareRunArguments } from './types.mts';

import {
  CheckOptionDescriptions,
  parseMemberChoice,
  reviewPreparationArgumentsOf,
  reviewPreparationCommandNamed,
} from '../../../pr-reviewing/index.mts';

import { CommandName } from './constants.mts';

const PrepareRunCommand = reviewPreparationCommandNamed(CommandName)
  .argument('<numbers...>', 'the pull requests to review together, in the order the run lists them')
  .option('--member <choice>', CheckOptionDescriptions.member, parseMemberChoice);

const invalid = (detail: string): { readonly error: ArgumentsError } => ({
  error: new ArgumentsError({ detail, kind: ArgumentsErrorKind.Invalid }),
});

/**
 * Parses the `prepare-run` command line, refusing a pull request number that is not a positive
 * integer, a number named twice, a `--member` value naming a pull request outside the run and a
 * selection flag that is repeated or empty.
 */
export const parsePrepareRunArguments = (
  argv: readonly string[],
): Result<PrepareRunArguments, ArgumentsError> => {
  const { data, error } = PrepareRunCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  const refused = data.positionals[0].find(value => positiveIntegerOf(value) === null);
  if (refused !== undefined) {
    return invalid(`${refused} is not a pull request number.`);
  }
  const numbers = data.positionals[0].map(Number);
  if (new Set(numbers).size !== numbers.length) {
    return invalid('each pull request number is named once.');
  }
  const overrides: ReadonlyMap<number, ReviewCheckChoices> = data.options.member ?? new Map();
  for (const number of overrides.keys()) {
    if (!numbers.includes(number)) {
      return invalid(`--member names #${number}, which is not a pull request of the run.`);
    }
  }
  const read = reviewPreparationArgumentsOf(data.options);
  if (read.error !== undefined) {
    return read;
  }
  return {
    data: {
      ...read.data,
      choices: ReviewRunChoices.of({ defaults: read.data.choices, overrides }),
      numbers,
    },
  };
};
