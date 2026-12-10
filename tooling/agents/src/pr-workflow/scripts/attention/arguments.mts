import { ArgumentsError, ArgumentsErrorKind, Command } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import { positiveIntegerOf } from '@tooling/lib/integers';

import type { AttentionArguments } from './types.mts';

import { AttentionSubcommand } from './constants.mts';

const SessionDescription = 'the id of the calling session, read from the environment if absent';

const CheckCommand = Command.named(AttentionSubcommand.Check)
  .argument('<pullRequest>', 'the pull request number')
  .option('--json', 'print the steps as JSON')
  .option('--session <id>', SessionDescription);

const DeferCommand = Command.named(AttentionSubcommand.Defer)
  .argument('<pullRequest>', 'the pull request number')
  .argument('<obligation>', 'the id of the obligation to close without acting on it')
  .requiredOption('--reason <text>', 'why the obligation is closed without acting on it')
  .option('--session <id>', SessionDescription);

const ReleaseCommand = Command.named(AttentionSubcommand.Release)
  .argument('<pullRequest>', 'the pull request number')
  .option('--session <id>', SessionDescription);

const invalid = (detail: string): { readonly error: ArgumentsError } => ({
  error: new ArgumentsError({ detail, kind: ArgumentsErrorKind.Invalid }),
});

const pullRequestOf = (raw: string): Result<number, ArgumentsError> => {
  const number = positiveIntegerOf(raw);
  return number === null
    ? invalid('the pull request number is a positive integer')
    : { data: number };
};

/**
 * Parses the `pr-attention` command line, whose first argument names the subcommand, into the
 * arguments of that subcommand.
 */
export const parseAttentionArguments = (
  argv: readonly string[],
): Result<AttentionArguments, ArgumentsError> => {
  const [subcommand, ...rest] = argv;
  switch (subcommand) {
    case AttentionSubcommand.Check: {
      const { data, error } = CheckCommand.parseArguments(rest);
      if (error !== undefined) {
        return { error };
      }
      const pullRequest = pullRequestOf(data.positionals[0]);
      return pullRequest.error === undefined
        ? {
            data: {
              json: data.options.json === true,
              pullRequest: pullRequest.data,
              session: data.options.session,
              subcommand,
            },
          }
        : pullRequest;
    }
    case AttentionSubcommand.Defer: {
      const { data, error } = DeferCommand.parseArguments(rest);
      if (error !== undefined) {
        return { error };
      }
      if (data.options.reason.trim() === '') {
        return invalid('--reason needs the reason the obligation is closed without acting');
      }
      const pullRequest = pullRequestOf(data.positionals[0]);
      return pullRequest.error === undefined
        ? {
            data: {
              obligation: data.positionals[1],
              pullRequest: pullRequest.data,
              reason: data.options.reason,
              session: data.options.session,
              subcommand,
            },
          }
        : pullRequest;
    }
    case AttentionSubcommand.Release: {
      const { data, error } = ReleaseCommand.parseArguments(rest);
      if (error !== undefined) {
        return { error };
      }
      const pullRequest = pullRequestOf(data.positionals[0]);
      return pullRequest.error === undefined
        ? {
            data: {
              pullRequest: pullRequest.data,
              session: data.options.session,
              subcommand,
            },
          }
        : pullRequest;
    }
    default:
      return invalid('the first argument is check, defer or release');
  }
};
