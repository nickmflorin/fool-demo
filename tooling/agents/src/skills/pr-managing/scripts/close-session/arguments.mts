import { ArgumentsError, ArgumentsErrorKind, Command } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';

import type { CloseSessionArguments } from './types.mts';

const CloseSessionCommand = Command.named('close-session').option(
  '--name <name>',
  'the name of the background session to stop and remove, as pr-<number>-<operation>',
);

/**
 * Parses the command line of the close-session command, refusing a missing or empty `--name`.
 */
export const parseCloseSessionArguments = (
  argv: readonly string[],
): Result<CloseSessionArguments, ArgumentsError> => {
  const { data, error } = CloseSessionCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  if (data.options.name === undefined || data.options.name === '') {
    return {
      error: new ArgumentsError({
        detail: '--name needs the name of the background session to close',
        kind: ArgumentsErrorKind.Invalid,
      }),
    };
  }
  return { data: { name: data.options.name } };
};
