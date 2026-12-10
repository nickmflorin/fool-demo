import { ArgumentsError, ArgumentsErrorKind, Command } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import { positiveIntegerOf } from '@tooling/lib/integers';

import type { ReleaseClaimArguments } from './types.mts';

const ReleaseClaimCommand = Command.named('release-claim')
  .argument('<numbers...>', 'the pull requests whose head branches are released')
  .requiredOption('--session <id>', 'the id of the session releasing its claim');

const invalid = (detail: string): Result<never, ArgumentsError> => ({
  error: new ArgumentsError({ detail, kind: ArgumentsErrorKind.Invalid }),
});

/**
 * Parses the release-claim command line into the pull request numbers and the releasing session.
 *
 * An empty `--session` is refused, since a shell expands an unset variable passed as the id to an
 * empty string.
 */
export const parseReleaseClaimArguments = (
  argv: readonly string[],
): Result<ReleaseClaimArguments, ArgumentsError> => {
  const { data, error } = ReleaseClaimCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  const pullRequests = data.positionals[0].flatMap(raw => positiveIntegerOf(raw) ?? []);
  if (pullRequests.length < data.positionals[0].length) {
    return invalid('every pull request number must be a positive integer.');
  }
  if (data.options.session === '') {
    return invalid('--session needs the id of the session releasing its claim.');
  }
  return { data: { pullRequests, session: data.options.session } };
};
