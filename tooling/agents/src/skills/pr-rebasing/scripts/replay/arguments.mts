import { ArgumentsError, ArgumentsErrorKind, Command } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import { positiveIntegerOf } from '@tooling/lib/integers';

import type { ReplayArguments } from './types.mts';

const ReplayCommand = Command.named('pr-rebasing:replay')
  .argument('<number>', 'the pull request whose rebase is decided and, where clean, replayed')
  .requiredOption('--session <id>', 'the id of the calling session, which is never a holder')
  .option('--old-base <ref>', 'the commit the branch was cut from, where its base was rewritten')
  .option('--json', 'print the decision and the replay as JSON')
  .option('--dry-run', 'decide the route and replay nothing')
  .option('--approved', 'replay where the rebase setting is ask and the developer said yes')
  .option('--stacked', 'rebase a pull request whose base branch was pushed, where it is behind');

/**
 * Parses the replay command line, or returns an {@link ArgumentsError} where it asks for help, is
 * malformed or names no positive pull request number.
 */
export const parseReplayArguments = (
  argv: readonly string[],
): Result<ReplayArguments, ArgumentsError> => {
  const { data, error } = ReplayCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  const number = positiveIntegerOf(data.positionals[0]);
  if (number === null) {
    return {
      error: new ArgumentsError({
        detail: 'the pull request number is a positive integer',
        kind: ArgumentsErrorKind.Invalid,
      }),
    };
  }
  return {
    data: {
      isApproved: data.options.approved === true,
      isDryRun: data.options.dryRun === true,
      isStacked: data.options.stacked === true,
      json: data.options.json === true,
      number,
      oldBase: data.options.oldBase,
      session: data.options.session,
    },
  };
};
