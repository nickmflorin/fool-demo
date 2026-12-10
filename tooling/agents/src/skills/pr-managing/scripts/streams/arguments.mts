import {
  ArgumentsError,
  ArgumentsErrorKind,
  commaList,
  Command,
  InvalidArgumentError,
} from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import type { PullRequestAuthorSelection } from '@tooling/monorepo/model';
import { DraftFilter, PullRequestAuthorKind, PullRequestOperation } from '@tooling/monorepo/model';

import type { StreamsArguments, StreamsAuthorFlags } from './types.mts';

const operationOf = (value: string): PullRequestOperation => {
  const operation = Object.values(PullRequestOperation).find(member => member === value);
  if (operation === undefined) {
    throw new InvalidArgumentError(
      `Expected one of ${Object.values(PullRequestOperation).join(', ')}.`,
    );
  }
  return operation;
};

const StreamsCommand = Command.named('streams')
  .argument('[numbers...]', 'the pull request numbers to report on, whatever their author')
  .option('--any-author', 'select every open pull request, whatever its author')
  .option(
    '--author <name>',
    'the author whose pull requests are selected when no numbers are named',
  )
  .option('--base <ref>', 'only the pull requests based on this ref; judges named numbers alone')
  .option('--draft', 'only draft pull requests; judges named numbers alone')
  .option('--no-draft', 'only pull requests that are not drafts; judges named numbers alone')
  .option('--exclude <numbers>', 'a comma separated list of pull request numbers to leave out')
  .option('--json', 'print the report as JSON')
  .option('--live <ids>', 'a comma separated list of live session ids', commaList)
  .option(
    '--operation <name>',
    'the operation the named pull requests are for, which decides whether their streams are work',
    operationOf,
  )
  .option('--projects <path>', 'the Claude Code projects directory to read sessions from')
  .option('--session <id>', 'the id of the calling session, which is never counted as a holder');

const numbersOf = (items: readonly string[]): null | number[] => {
  const numbers = items.map(Number);
  return numbers.every(number => Number.isInteger(number) && number > 0) ? numbers : null;
};

const draftFilterOf = (draft: boolean | undefined): DraftFilter => {
  if (draft === undefined) {
    return DraftFilter.Any;
  }
  return draft ? DraftFilter.Only : DraftFilter.None;
};

const authorsOf = ({
  anyAuthor,
  author,
  numbers,
}: StreamsAuthorFlags): PullRequestAuthorSelection => {
  if (author !== undefined) {
    return { kind: PullRequestAuthorKind.Named, login: author };
  }
  if (anyAuthor === true || numbers.length > 0) {
    return { kind: PullRequestAuthorKind.Any };
  }
  return { kind: PullRequestAuthorKind.SignedIn };
};

/**
 * Parses the streams command line into {@link StreamsArguments}, refusing a pull request number
 * that is not a positive integer, a missing or empty `--session`, an empty `--author`, `--author`
 * beside named pull request numbers or `--any-author`, and `--draft` beside `--no-draft`.
 */
export const parseStreamsArguments = (
  argv: readonly string[],
): Result<StreamsArguments, ArgumentsError> => {
  const { data, error } = StreamsCommand.parseArguments(argv);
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
  if (data.options.author === '') {
    return {
      error: new ArgumentsError({
        detail: '--author needs the login of the author whose pull requests are selected',
        kind: ArgumentsErrorKind.Invalid,
      }),
    };
  }
  if (numbers.length > 0 && data.options.author !== undefined) {
    return {
      error: new ArgumentsError({
        detail: '--author selects only where no pull request numbers are named, so pass one',
        kind: ArgumentsErrorKind.Invalid,
      }),
    };
  }
  if (data.options.anyAuthor === true && data.options.author !== undefined) {
    return {
      error: new ArgumentsError({
        detail: '--any-author and --author contradict each other, so pass one',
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
      authors: authorsOf({
        anyAuthor: data.options.anyAuthor,
        author: data.options.author,
        numbers,
      }),
      base: data.options.base,
      drafts: draftFilterOf(data.options.draft),
      exclude,
      json: data.options.json === true,
      live: data.options.live ?? [],
      numbers,
      operation: data.options.operation,
      projects: data.options.projects,
      session: data.options.session,
    },
  };
};
