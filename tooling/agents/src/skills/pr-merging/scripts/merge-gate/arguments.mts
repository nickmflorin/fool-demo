import { ArgumentsError, ArgumentsErrorKind, Command } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';

import type { MergeGateArguments } from './types.mts';

const PositiveIntegerPattern = /^[1-9]\d*$/;

const MergeGateCommand = Command.named('merge-gate')
  .option('--pull-request <number>', 'the pull request whose merge gate is read')
  .option('--admin', 'lift the review-required hold')
  .option('--after <number>', 'hold the merge until this pull request has merged or closed');

const invalid = (detail: string): { readonly error: ArgumentsError } => ({
  error: new ArgumentsError({ detail, kind: ArgumentsErrorKind.Invalid }),
});

export const parseMergeGateArguments = (
  argv: readonly string[],
): Result<MergeGateArguments, ArgumentsError> => {
  const { data, error } = MergeGateCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  if (
    data.options.pullRequest === undefined ||
    !PositiveIntegerPattern.test(data.options.pullRequest)
  ) {
    return invalid('--pull-request needs a positive integer pull request number');
  }
  if (data.options.after !== undefined && !PositiveIntegerPattern.test(data.options.after)) {
    return invalid('--after needs a positive integer pull request number');
  }
  return {
    data: {
      admin: data.options.admin === true,
      after: data.options.after === undefined ? null : Number(data.options.after),
      pullRequest: Number(data.options.pullRequest),
    },
  };
};
