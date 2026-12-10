import {
  Command as CommanderCommand,
  InvalidArgumentError,
  Option,
} from '@commander-js/extra-typings';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Command } from '../../src/cli/command.mts';
import { ArgumentsErrorKind } from '../../src/cli/errors.mts';
import { collectedList, commaList } from '../../src/cli/option-parsers.mts';

const spyOnOutput = () => ({
  consoleError: vi.spyOn(console, 'error').mockImplementation(() => undefined),
  consoleLog: vi.spyOn(console, 'log').mockImplementation(() => undefined),
  exit: vi.spyOn(process, 'exit').mockImplementation(() => {
    throw new Error('process.exit was called');
  }),
  stderr: vi.spyOn(process.stderr, 'write').mockImplementation(() => true),
  stdout: vi.spyOn(process.stdout, 'write').mockImplementation(() => true),
});

const parseWithSubcommand = (argv: readonly string[]) =>
  Command.named('tool')
    .addCommand(new CommanderCommand('sub').option('--level <level>').action(() => undefined))
    .parseArguments(argv);

const parseCount = (value: string): number => Number(value);

describe('Command.parseArguments', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each<[string, () => unknown, unknown]>([
    [
      'keeps the last value of a repeated value flag',
      () =>
        Command.named('tool')
          .option('--name <value>')
          .parseArguments(['--name', 'a', '--name', 'b']),
      { data: { options: { name: 'b' }, positionals: [] } },
    ],
    [
      'accumulates a repeated collected-list flag across occurrences, split on commas',
      () =>
        Command.named('tool')
          .option('--tag <tag>', 'tags', collectedList)
          .parseArguments(['--tag', 'a,b', '--tag', 'c']),
      { data: { options: { tag: ['a', 'b', 'c'] }, positionals: [] } },
    ],
    [
      'reads a comma-list option as its trimmed non-empty items',
      () =>
        Command.named('tool')
          .option('--names <names>', 'names', commaList)
          .parseArguments(['--names', ' a, ,b ']),
      { data: { options: { names: ['a', 'b'] }, positionals: [] } },
    ],
    [
      'reads a required option that is passed',
      () => Command.named('tool').requiredOption('--name <value>').parseArguments(['--name', 'a']),
      { data: { options: { name: 'a' }, positionals: [] } },
    ],
    [
      'applies the parser of a required option to its passed value',
      () =>
        Command.named('tool')
          .requiredOption('--names <value>', 'names', commaList)
          .parseArguments(['--names', ' a, ,b ']),
      { data: { options: { names: ['a', 'b'] }, positionals: [] } },
    ],
    [
      'reads the default of a prebuilt option added with addOption where it is absent',
      () =>
        Command.named('tool')
          .addOption(new Option('--mode <mode>').default('fast'))
          .parseArguments([]),
      { data: { options: { mode: 'fast' }, positionals: [] } },
    ],
    [
      'reads a prebuilt option added with addOption where it is passed',
      () =>
        Command.named('tool')
          .addOption(new Option('--mode <mode>').default('fast'))
          .parseArguments(['--mode', 'slow']),
      { data: { options: { mode: 'slow' }, positionals: [] } },
    ],
    [
      'passes an unknown flag through as a positional where unknown options are allowed',
      () =>
        Command.named('tool')
          .argument('[rest...]')
          .allowUnknownOption()
          .parseArguments(['--bogus']),
      { data: { options: {}, positionals: [['--bogus']] } },
    ],
    [
      'reads a negated flag as true where it is absent',
      () => Command.named('tool').option('--no-color').parseArguments([]),
      { data: { options: { color: true }, positionals: [] } },
    ],
    [
      'reads a negated flag as false where it is passed',
      () => Command.named('tool').option('--no-color').parseArguments(['--no-color']),
      { data: { options: { color: false }, positionals: [] } },
    ],
    [
      'delivers plain, typed and variadic positionals in order',
      () =>
        Command.named('tool')
          .argument('<name>')
          .argument('<count>', 'count', parseCount)
          .argument('[rest...]')
          .parseArguments(['a', '3', 'x', 'y']),
      { data: { options: {}, positionals: ['a', 3, ['x', 'y']] } },
    ],
  ])('%s, returning data with no error key', (_label, parse, expected) => {
    expect(parse()).toStrictEqual(expected);
  });

  it.each<[string, () => unknown, string]>([
    ['an unknown flag', () => Command.named('tool').parseArguments(['--bogus']), "'--bogus'"],
    [
      'an option missing its required value',
      () => Command.named('tool').option('--name <value>').parseArguments(['--name']),
      "'--name <value>'",
    ],
    [
      'a missing required option',
      () => Command.named('tool').requiredOption('--name <value>').parseArguments([]),
      "'--name <value>'",
    ],
    [
      'a missing required option that has a parser',
      () =>
        Command.named('tool')
          .requiredOption('--names <value>', 'names', commaList)
          .parseArguments([]),
      "'--names <value>'",
    ],
    [
      'a missing required positional',
      () => Command.named('tool').argument('<file>').parseArguments([]),
      "'file'",
    ],
    [
      'an unknown flag on a subcommand declared before the call',
      () => parseWithSubcommand(['sub', '--bogus']),
      "'--bogus'",
    ],
    ['a parent called with no subcommand', () => parseWithSubcommand([]), 'Usage: tool'],
    [
      'an unknown flag where unknown options are explicitly disallowed',
      () => Command.named('tool').allowUnknownOption(false).parseArguments(['--bogus']),
      "'--bogus'",
    ],
    [
      '--help where the help option is disabled',
      () => Command.named('tool').helpOption(false).parseArguments(['--help']),
      "'--help'",
    ],
  ])(
    'returns an Invalid error naming the input for %s, writing and exiting nothing',
    (_label, parse, named) => {
      const message: unknown = expect.stringContaining(named);
      const output = spyOnOutput();
      expect(parse()).toMatchObject({ error: { kind: ArgumentsErrorKind.Invalid, message } });
      expect(Object.values(output).map(spy => spy.mock.calls)).toStrictEqual([[], [], [], [], []]);
    },
  );

  it.each<[string, () => unknown, string]>([
    ['--help', () => Command.named('tool').parseArguments(['--help']), 'Usage: tool'],
    [
      '--version',
      () => Command.named('tool').version('1.2.3').parseArguments(['--version']),
      '1.2.3',
    ],
    ['--help on a subcommand', () => parseWithSubcommand(['sub', '--help']), 'Usage: tool sub'],
    [
      'a custom help flag',
      () =>
        Command.named('tool')
          .helpOption('--assist', 'show assistance')
          .parseArguments(['--assist']),
      '--assist',
    ],
  ])(
    'returns a Help error carrying the text commander wrote for %s, writing and exiting nothing',
    (_label, parse, text) => {
      const message: unknown = expect.stringContaining(text);
      const output = spyOnOutput();
      expect(parse()).toMatchObject({ error: { kind: ArgumentsErrorKind.Help, message } });
      expect(Object.values(output).map(spy => spy.mock.calls)).toStrictEqual([[], [], [], [], []]);
    },
  );

  it('strips the error prefix commander puts on an invalid-input message', () => {
    const message: unknown = expect.stringMatching(/^unknown option '--bogus'/);
    expect(Command.named('tool').parseArguments(['--bogus'])).toMatchObject({
      error: { kind: ArgumentsErrorKind.Invalid, message },
    });
  });

  it('returns an Invalid error carrying the cause where a parser rejects its value', () => {
    const rejectCount = (value: string): never => {
      throw new InvalidArgumentError(`"${value}" is not a count.`);
    };

    const message: unknown = expect.stringContaining('"many" is not a count.');
    const cause: unknown = expect.objectContaining({ code: 'commander.invalidArgument' });
    expect(
      Command.named('tool')
        .option('--count <count>', 'count', rejectCount)
        .parseArguments(['--count', 'many']),
    ).toMatchObject({ error: { cause, kind: ArgumentsErrorKind.Invalid, message } });
  });

  it('rethrows an error a parser throws that is not a commander error', () => {
    const failCount = (): never => {
      throw new Error('parser defect');
    };

    expect(() =>
      Command.named('tool')
        .option('--count <count>', 'count', failCount)
        .parseArguments(['--count', '1']),
    ).toThrow('parser defect');
  });

  it('leaves the argv it is given unchanged', () => {
    const argv = ['--name', 'a'];
    Command.named('tool').option('--name <value>').parseArguments(argv);
    expect(argv).toStrictEqual(['--name', 'a']);
  });
});
