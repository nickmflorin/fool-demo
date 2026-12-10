import { basename } from 'node:path';

import { shellQuote } from './statements.mts';

const EnvironmentAssignmentPattern = /^[A-Za-z_][A-Za-z0-9_]*=/;

const LeadingBackslashPattern = /^\\/;

const Shells = new Set(['bash', 'dash', 'ksh', 'sh', 'zsh']);

const ShellCommandFlagPattern = /^-[A-Za-z]*c[A-Za-z]*$/;

const ShellOptionsTakingValue = new Set(['+O', '+o', '-O', '-o']);

const FindExecPrimaries = new Set(['-exec', '-execdir', '-ok', '-okdir']);

const FindExecTerminator = ';';

const FindBatchTerminator = '+';

const FindPathPlaceholder = '{}';

interface CommandWrapper {
  readonly commandStringOptions: ReadonlySet<string>;
  readonly leadingOperands: number;
  readonly optionsTakingValue: ReadonlySet<string>;
  readonly skipsAssignments: boolean;
}

const prefixWrapper = (optionsTakingValue: readonly string[]): CommandWrapper => ({
  commandStringOptions: new Set(),
  leadingOperands: 0,
  optionsTakingValue: new Set(optionsTakingValue),
  skipsAssignments: false,
});

const CommandWrappers = new Map<string, CommandWrapper>([
  ['caffeinate', prefixWrapper(['-t', '-w'])],
  ['command', prefixWrapper([])],
  ['doas', prefixWrapper(['-C', '-u'])],
  [
    'env',
    {
      commandStringOptions: new Set(['-S', '--split-string']),
      leadingOperands: 0,
      optionsTakingValue: new Set(['-C', '-u', '--chdir', '--unset']),
      skipsAssignments: true,
    },
  ],
  ['exec', prefixWrapper(['-a'])],
  [
    'flock',
    {
      commandStringOptions: new Set(['-c', '--command']),
      leadingOperands: 1,
      optionsTakingValue: new Set(['-E', '-w', '--conflict-exit-code', '--timeout', '--wait']),
      skipsAssignments: false,
    },
  ],
  ['nice', prefixWrapper(['-n', '--adjustment'])],
  ['nohup', prefixWrapper([])],
  ['setsid', prefixWrapper([])],
  ['stdbuf', prefixWrapper(['-e', '-i', '-o', '--error', '--input', '--output'])],
  [
    'sudo',
    prefixWrapper([
      '-C',
      '-D',
      '-T',
      '-U',
      '-g',
      '-h',
      '-p',
      '-r',
      '-t',
      '-u',
      '--chdir',
      '--close-from',
      '--command-timeout',
      '--group',
      '--host',
      '--other-user',
      '--prompt',
      '--role',
      '--type',
      '--user',
    ]),
  ],
  ['time', prefixWrapper(['-f', '-o', '--format', '--output'])],
  ['timeout', { ...prefixWrapper(['-k', '-s', '--kill-after', '--signal']), leadingOperands: 1 }],
  [
    'xargs',
    prefixWrapper([
      '-E',
      '-I',
      '-L',
      '-P',
      '-a',
      '-d',
      '-n',
      '-s',
      '--arg-file',
      '--delimiter',
      '--eof',
      '--max-args',
      '--max-chars',
      '--max-lines',
      '--max-procs',
      '--replace',
    ]),
  ],
]);

interface WrapperCursor {
  readonly assignments: readonly string[];
  readonly leadingOperands: number;
  readonly optionsEnded: boolean;
  readonly wrapper: CommandWrapper;
}

interface ShellOptionScan {
  readonly hasCommandFlag: boolean;
}

type Unwrapped = { readonly assignments: readonly string[] } & (
  | { readonly command: string; readonly words?: never }
  | { readonly command?: never; readonly words: readonly string[] }
);

export type Innermost = { readonly assignments: readonly string[]; readonly depth: number } & (
  | { readonly command: string; readonly truncated?: never; readonly words?: never }
  | { readonly command?: never; readonly truncated: boolean; readonly words: readonly string[] }
);

export interface UnwrapScope {
  readonly assignments: readonly string[];
  readonly depth: number;
  readonly maxDepth: number;
}

export const commandNameOf = (word: string): string =>
  basename(word.replace(LeadingBackslashPattern, ''));

export const assignmentCountOf = (words: readonly string[]): number => {
  const commandStart = words.findIndex(word => !EnvironmentAssignmentPattern.test(word));
  return commandStart === -1 ? words.length : commandStart;
};

const commandAfterWrapper = (remaining: readonly string[], cursor: WrapperCursor): Unwrapped => {
  const word = remaining.at(0);
  if (word === undefined) {
    return { assignments: cursor.assignments, words: [] };
  }
  if (!cursor.optionsEnded && word === '--') {
    return commandAfterWrapper(remaining.slice(1), { ...cursor, optionsEnded: true });
  }
  if (!cursor.optionsEnded && word.startsWith('-')) {
    if (cursor.wrapper.commandStringOptions.has(word)) {
      return { assignments: cursor.assignments, command: remaining.at(1) ?? '' };
    }
    const consumed = cursor.wrapper.optionsTakingValue.has(word) ? 2 : 1;
    return commandAfterWrapper(remaining.slice(consumed), cursor);
  }
  if (cursor.wrapper.skipsAssignments && EnvironmentAssignmentPattern.test(word)) {
    return commandAfterWrapper(remaining.slice(1), {
      ...cursor,
      assignments: [...cursor.assignments, word],
    });
  }
  if (cursor.leadingOperands > 0) {
    return commandAfterWrapper(remaining.slice(1), {
      ...cursor,
      leadingOperands: cursor.leadingOperands - 1,
    });
  }
  return { assignments: cursor.assignments, words: remaining };
};

const shellCommandOf = (remaining: readonly string[], scan: ShellOptionScan): null | string => {
  const word = remaining.at(0);
  if (word === undefined) {
    return null;
  }
  if (ShellOptionsTakingValue.has(word)) {
    return shellCommandOf(remaining.slice(2), scan);
  }
  if (word.startsWith('-') || word.startsWith('+')) {
    return shellCommandOf(remaining.slice(1), {
      hasCommandFlag: scan.hasCommandFlag || ShellCommandFlagPattern.test(word),
    });
  }
  return scan.hasCommandFlag ? word : null;
};

/**
 * Reads the command each `-exec`, `-execdir`, `-ok` and `-okdir` primary of a `find` call runs.
 *
 * The `find` utility runs every such primary as a separate command, so one call can run several,
 * and each is read rather than the first alone.
 */
const findExecCommandsOf = (words: readonly string[]): readonly (readonly string[])[] => {
  const primary = words.findIndex(word => FindExecPrimaries.has(word));
  if (primary === -1) {
    return [];
  }
  const command = words.slice(primary + 1);
  const end = command.findIndex(
    (word, position) =>
      word === FindExecTerminator ||
      (word === FindBatchTerminator &&
        position > 0 &&
        command.at(position - 1) === FindPathPlaceholder),
  );
  return end === -1
    ? [command]
    : [command.slice(0, end), ...findExecCommandsOf(command.slice(end + 1))];
};

const unwrappedOf = (words: readonly string[]): null | Unwrapped => {
  const head = words.at(0);
  if (head === undefined) {
    return null;
  }
  const name = commandNameOf(head);
  if (name === 'eval') {
    return { assignments: [], command: words.slice(1).join(' ') };
  }
  if (Shells.has(name)) {
    const command = shellCommandOf(words.slice(1), { hasCommandFlag: false });
    return command === null ? null : { assignments: [], command };
  }
  if (name === 'find') {
    const commands = findExecCommandsOf(words.slice(1));
    const only = commands.at(0);
    if (only === undefined) {
      return null;
    }
    return commands.length === 1
      ? { assignments: [], words: only }
      : {
          assignments: [],
          command: commands.map(run => run.map(shellQuote).join(' ')).join(' ; '),
        };
  }
  const wrapper = CommandWrappers.get(name);
  return wrapper === undefined
    ? null
    : commandAfterWrapper(words.slice(1), {
        assignments: [],
        leadingOperands: wrapper.leadingOperands,
        optionsEnded: false,
        wrapper,
      });
};

export const innermostOf = (
  words: readonly string[],
  { assignments, depth, maxDepth }: UnwrapScope,
): Innermost => {
  const unwrapped = unwrappedOf(words);
  if (unwrapped === null) {
    return { assignments, depth, truncated: false, words };
  }
  if (depth >= maxDepth) {
    return { assignments, depth, truncated: true, words };
  }
  const merged = [...assignments, ...unwrapped.assignments];
  if (unwrapped.command !== undefined) {
    return { assignments: merged, command: unwrapped.command, depth: depth + 1 };
  }
  const count = assignmentCountOf(unwrapped.words);
  return innermostOf(unwrapped.words.slice(count), {
    assignments: [...merged, ...unwrapped.words.slice(0, count)],
    depth: depth + 1,
    maxDepth,
  });
};
