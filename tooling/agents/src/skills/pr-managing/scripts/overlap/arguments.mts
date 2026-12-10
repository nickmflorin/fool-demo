import { ArgumentsError, ArgumentsErrorKind, Command } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import { positiveIntegerOf } from '@tooling/lib/integers';

import type { OverlapArguments } from './types.mts';

const OverlapCommand = Command.named('overlap')
  .argument('<numbers...>', 'the pull requests whose changed files are compared')
  .option('--json', 'prints the sizes and the shared files as one JSON document');

const invalid = (detail: string): Result<never, ArgumentsError> => ({
  error: new ArgumentsError({ detail, kind: ArgumentsErrorKind.Invalid }),
});

export const parseOverlapArguments = (
  argv: readonly string[],
): Result<OverlapArguments, ArgumentsError> => {
  const { data, error } = OverlapCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  const parsed = data.positionals[0].map(raw => positiveIntegerOf(raw));
  const numbers = [...new Set(parsed)].flatMap(number => (number === null ? [] : [number]));
  if (parsed.includes(null)) {
    return invalid('every pull request number must be a positive integer.');
  }
  if (numbers.length < 2) {
    return invalid('two or more distinct pull request numbers are needed.');
  }
  return { data: { json: data.options.json === true, numbers } };
};
