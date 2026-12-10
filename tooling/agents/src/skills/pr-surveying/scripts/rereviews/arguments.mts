import { ArgumentsError, ArgumentsErrorKind, Command } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';

import type { ReReviewsArguments } from './types.mts';

const ReReviewsCommand = Command.named('rereviews')
  .option('--author <login>', 'narrow the survey to the pull requests this author opened')
  .option('--json', 'print the whole queue as a JSON document')
  .option('--document <path>', 'write the whole queue as a JSON document to this file');

export const parseReReviewsArguments = (
  argv: readonly string[],
): Result<ReReviewsArguments, ArgumentsError> => {
  const { data, error } = ReReviewsCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  if (data.options.author?.trim() === '') {
    return {
      error: new ArgumentsError({
        detail: '--author needs a login',
        kind: ArgumentsErrorKind.Invalid,
      }),
    };
  }
  if (data.options.document?.trim() === '') {
    return {
      error: new ArgumentsError({
        detail: '--document needs a path',
        kind: ArgumentsErrorKind.Invalid,
      }),
    };
  }
  return {
    data: {
      author: data.options.author ?? null,
      document: data.options.document ?? null,
      json: data.options.json === true,
    },
  };
};
