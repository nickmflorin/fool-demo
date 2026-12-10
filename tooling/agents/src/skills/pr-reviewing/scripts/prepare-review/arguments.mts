import { ArgumentsError, ArgumentsErrorKind } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import { positiveIntegerOf } from '@tooling/lib/integers';

import type { PrepareReviewArguments } from './types.mts';

import { reviewPreparationArgumentsOf, reviewPreparationCommandNamed } from '../../index.mts';

import { CommandName } from './constants.mts';

const PrepareReviewCommand = reviewPreparationCommandNamed(CommandName).argument(
  '<number>',
  'the number of the pull request to review',
);

const invalid = (detail: string): { readonly error: ArgumentsError } => ({
  error: new ArgumentsError({ detail, kind: ArgumentsErrorKind.Invalid }),
});

/**
 * Parses the `prepare-review` command line for the one pull request it reviews, refusing a number
 * that is not a positive integer and a selection flag that is repeated or empty.
 */
export const parsePrepareReviewArguments = (
  argv: readonly string[],
): Result<PrepareReviewArguments, ArgumentsError> => {
  const { data, error } = PrepareReviewCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  const number = positiveIntegerOf(data.positionals[0]);
  if (number === null) {
    return invalid(`${data.positionals[0]} is not a pull request number.`);
  }
  const read = reviewPreparationArgumentsOf(data.options);
  if (read.error !== undefined) {
    return read;
  }
  return { data: { ...read.data, number } };
};
