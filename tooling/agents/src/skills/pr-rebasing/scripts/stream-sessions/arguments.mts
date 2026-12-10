import { ArgumentsError, ArgumentsErrorKind, commaList, Command } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import { DraftFilter } from '@tooling/monorepo/model';

import type { StreamSessionsArguments } from './types.mts';

const CommandName = 'stream-sessions';

const StreamSessionsCommand = Command.named(CommandName)
  .argument('[numbers...]', 'the pull request numbers to report on')
  .option('--author <name>', 'the author whose pull requests are read')
  .option('--base <ref>', 'only the pull requests based on this ref')
  .option('--draft', 'only draft pull requests')
  .option('--no-draft', 'only pull requests that are not drafts')
  .option('--exclude <numbers>', 'a comma separated list of pull request numbers to leave out')
  .option('--json', 'print the report as JSON')
  .option('--live <ids>', 'a comma separated list of live session ids', commaList)
  .option('--projects <path>', 'the Claude Code projects directory to read sessions from')
  .option('--session <id>', 'the id of the calling session, which is never counted as a holder');

const numbersOf = (items: readonly string[]): null | readonly number[] => {
  const numbers = items.map(Number);
  return numbers.every(number => Number.isInteger(number) && number > 0) ? numbers : null;
};

const draftFilterOf = (draft: boolean | undefined): DraftFilter => {
  if (draft === undefined) {
    return DraftFilter.Any;
  }
  return draft ? DraftFilter.Only : DraftFilter.None;
};

/**
 * Parses the stream-sessions command line into its arguments, or an error for help, invalid input,
 * non-positive-integer pull request numbers, a missing or empty `--session` or contradictory draft
 * flags.
 *
 * The contradiction between `--draft` and `--no-draft` is read from the raw argv, because commander
 * stores both under one option key where the last one wins, so the parsed options cannot show that
 * both were passed, and `--exclude` is checked after parsing because commander wraps the message of
 * a throwing `argParser` in its own `option ... argument ... is invalid` text.
 */
export const parseStreamSessionsArguments = (
  argv: readonly string[],
): Result<StreamSessionsArguments, ArgumentsError> => {
  const { data, error } = StreamSessionsCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  const numbers = numbersOf(data.positionals[0]);
  const exclude = numbersOf(commaList(data.options.exclude ?? ''));
  if (numbers === null || exclude === null) {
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
  if (
    new Set(argv.filter(argument => argument === '--draft' || argument === '--no-draft')).size > 1
  ) {
    return {
      error: new ArgumentsError({
        detail: '--draft and --no-draft contradict each other, so pass one',
        kind: ArgumentsErrorKind.Invalid,
      }),
    };
  }
  return {
    data: {
      author: data.options.author,
      base: data.options.base,
      drafts: draftFilterOf(data.options.draft),
      exclude,
      json: data.options.json === true,
      live: data.options.live ?? [],
      numbers,
      projects: data.options.projects,
      session: data.options.session,
    },
  };
};
