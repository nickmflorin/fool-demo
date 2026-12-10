import { CommanderError } from '@commander-js/extra-typings';
import { describe, expect, it } from 'vitest';

import { ArgumentsError, ArgumentsErrorKind } from '../../src/cli/errors.mts';

describe('ArgumentsError', () => {
  const cause = new Error('underlying');

  it.each<[string, ArgumentsError, Record<string, unknown>]>([
    [
      'is named ArgumentsError',
      new ArgumentsError({ detail: 'bad input', kind: ArgumentsErrorKind.Invalid }),
      { name: 'ArgumentsError' },
    ],
    [
      'carries its detail as the message',
      new ArgumentsError({ detail: 'bad input', kind: ArgumentsErrorKind.Invalid }),
      { kind: ArgumentsErrorKind.Invalid, message: 'bad input' },
    ],
    [
      'forwards the cause it was given',
      new ArgumentsError({ cause, detail: 'bad input', kind: ArgumentsErrorKind.Help }),
      { cause, kind: ArgumentsErrorKind.Help },
    ],
  ])('%s', (_label, error, expected) => {
    expect.hasAssertions();
    expect(error).toMatchObject(expected);
  });
});

describe('ArgumentsError.fromCommander', () => {
  it.each<[string, CommanderError, string, ArgumentsErrorKind, string]>([
    [
      'a help code with exit status 0 carries the written output as a Help error',
      new CommanderError(0, 'commander.helpDisplayed', '(outputHelp)'),
      'Usage: tool',
      ArgumentsErrorKind.Help,
      'Usage: tool',
    ],
    [
      'a help code with a non-zero exit carries the written output as an Invalid error',
      new CommanderError(1, 'commander.help', '(outputHelp)'),
      'Usage: tool',
      ArgumentsErrorKind.Invalid,
      'Usage: tool',
    ],
    [
      'a help code with a non-zero exit and nothing written falls back to the message',
      new CommanderError(1, 'commander.help', 'error: no command given'),
      '',
      ArgumentsErrorKind.Invalid,
      'no command given',
    ],
    [
      'a non-help code carries the message without the error prefix as an Invalid error',
      new CommanderError(1, 'commander.unknownOption', "error: unknown option '--bogus'"),
      'ignored',
      ArgumentsErrorKind.Invalid,
      "unknown option '--bogus'",
    ],
  ])('maps %s', (_label, error, written, kind, detail) => {
    const message: unknown = expect.stringContaining(detail);
    expect(ArgumentsError.fromCommander(error, { written })).toMatchObject({ kind, message });
  });
});
