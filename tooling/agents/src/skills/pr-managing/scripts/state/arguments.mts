import { ArgumentsError, ArgumentsErrorKind, Command } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import { positiveIntegerOf } from '@tooling/lib/integers';

import type { PullRequestStateArguments } from './types.mts';

const PullRequestStateCommand = Command.named('state')
  .argument('<numbers...>', 'the pull request numbers to report on')
  .option('--json', 'print the report as JSON')
  .option('--session <id>', 'the id of the calling session, which is never counted as a holder');

/**
 * Parses the command line of the state command, refusing a number that is not a positive integer
 * and a missing session id.
 */
export const parsePullRequestStateArguments = (
  argv: readonly string[],
): Result<PullRequestStateArguments, ArgumentsError> => {
  const { data, error } = PullRequestStateCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  const numbers = data.positionals[0].map(raw => positiveIntegerOf(raw));
  if (!numbers.every(number => number !== null)) {
    return {
      error: new ArgumentsError({
        detail: 'pull request numbers are positive integers',
        kind: ArgumentsErrorKind.Invalid,
      }),
    };
  }
  if (data.options.session === undefined || data.options.session === '') {
    return {
      error: new ArgumentsError({
        detail: '--session needs the calling session id, which is never counted as a holder',
        kind: ArgumentsErrorKind.Invalid,
      }),
    };
  }
  return {
    data: { json: data.options.json === true, numbers, session: data.options.session },
  };
};
