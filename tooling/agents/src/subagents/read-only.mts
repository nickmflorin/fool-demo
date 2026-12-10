import { isAbsolute, resolve } from 'node:path';

import { ReadGitSubcommands } from '@tooling/github/git';

const ReadCommands: ReadonlySet<string> = new Set([
  'basename',
  'cat',
  'cut',
  'dirname',
  'echo',
  'find',
  'grep',
  'head',
  'jq',
  'ls',
  'nl',
  'pwd',
  'rg',
  'sed',
  'sort',
  'tail',
  'test',
  'tr',
  'true',
  'uniq',
  'wc',
]);

/**
 * Defines the environment assignments a statement may open with.
 *
 * Any other can make a read run a program: `GIT_EXTERNAL_DIFF` and `GIT_CONFIG_COUNT` reach git's
 * drivers, and `RIPGREP_CONFIG_PATH` reaches `rg --pre`.
 */
const HarmlessAssignments: ReadonlySet<string> = new Set(['GIT_PAGER=cat', 'PAGER=cat']);

/**
 * Defines the git options that may stand before a subcommand on their own.
 *
 * Any other, `-c`, `--config-env` and `--exec-path` among them, can make a read subcommand run a
 * program.
 */
const GitGlobalFlags: ReadonlySet<string> = new Set([
  '--literal-pathspecs',
  '--no-optional-locks',
  '--no-pager',
  '-P',
]);

const GitPagerConfig = 'core.pager=cat';

const FindActions = [
  '-delete',
  '-exec',
  '-execdir',
  '-fls',
  '-fprint',
  '-fprint0',
  '-fprintf',
  '-ok',
  '-okdir',
];

const SedPrintScript = /^(?:(?:\d+|\$)(?:,(?:\d+|\$))?p;?)+$/;

const SedRefusal =
  "`sed` doing anything but printing lines, which it does as `sed -n '<first>,<last>p'`";

const Assignment = /^[A-Za-z_]\w*=/;

const Blank = /[\t ]/;

const Separator = /[\n&;|]/;

const Special = /[$()*<?[\\`{}]/;

const NestedOpeners = ['$(', '`', '(', ')', '<('];

const HarmlessRedirect = /^>(?:&(?:\d+|-)|[\t ]*\/dev\/null)(?![^\t\n &;|])/;

const FileDescriptor = /^\d+$/;

const LineContinuation = '\\\n';

const Route =
  'A review agent reads and never writes: read with `git diff`, `git show <sha>:<path>`, `git ' +
  'grep <sha>`, `git log`, `rg` and the Read tool, write every argument that holds a special ' +
  'character in single quotes, and return what a write would have carried in the report. The ' +
  'agent files are under .claude/agents/.';

interface RefusedOptions {
  /**
   * The long options refused under any prefix, since `getopt_long` and git's option parser each
   * accept an unambiguous abbreviation.
   */
  readonly long?: readonly string[];
  /**
   * The short option letters refused anywhere in a bundle such as `-uo`.
   */
  readonly short?: string;
  /**
   * The words refused as they stand, for the single-dash predicates `find` takes.
   */
  readonly words?: readonly string[];
}

type ArgumentCheck = (args: readonly string[]) => null | string;

type Parsed =
  | { readonly reason: string; readonly statements?: never }
  | { readonly reason?: never; readonly statements: readonly (readonly string[])[] };

const refusal = (what: string): string => `review-agent-read-only: refused ${what}. ${Route}`;

const refusesOption =
  ({ long = [], short = '', words = [] }: RefusedOptions) =>
  (word: string): boolean => {
    if (words.includes(word)) {
      return true;
    }
    if (word.startsWith('--')) {
      const name = word.slice(2).split('=', 1).join('');
      return name !== '' && long.some(option => option.startsWith(name));
    }
    return word.startsWith('-') && [...word.slice(1)].some(letter => short.includes(letter));
  };

const refusingOptions =
  (options: RefusedOptions, what: string): ArgumentCheck =>
  args =>
    args.some(refusesOption(options)) ? what : null;

/**
 * Reads the operands out of a command's arguments, as `getopt` would.
 *
 * The function `getopt` reads every word after the first `--` as an operand however it is spelled,
 * and a bare `-` as an operand naming standard input, so `uniq -- - -out` writes to the file
 * `-out`.
 */
const operandsOf = (args: readonly string[]): readonly string[] => {
  const end = args.indexOf('--');
  const options = end === -1 ? args : args.slice(0, end);
  const rest = end === -1 ? [] : args.slice(end + 1);
  return [...options.filter(arg => arg === '-' || !arg.startsWith('-')), ...rest];
};

const isSedPrint = (args: readonly string[]): boolean =>
  args.at(0) === '-n' &&
  SedPrintScript.test(args.at(1) ?? '') &&
  args.slice(2).every(arg => !arg.startsWith('-'));

const ArgumentChecks: ReadonlyMap<string, ArgumentCheck> = new Map([
  ['find', refusingOptions({ words: FindActions }, '`find` running a command or writing a file')],
  [
    'rg',
    refusingOptions(
      { long: ['hostname-bin', 'pre', 'pre-glob'] },
      '`rg` running a program on what it reads',
    ),
  ],
  ['sed', args => (isSedPrint(args) ? null : SedRefusal)],
  [
    'sort',
    refusingOptions(
      { long: ['compress-program', 'output'], short: 'o' },
      '`sort` running a program or writing a file',
    ),
  ],
  ['uniq', args => (operandsOf(args).length > 1 ? '`uniq` writing its output to a file' : null)],
]);

const writesGitOutput = refusingOptions({ long: ['output'] }, '`git` writing its output to a file');

const opensGitPager = refusingOptions(
  { long: ['open-files-in-pager'], short: 'O' },
  '`git grep` opening what it finds in a pager, which runs a program',
);

const reasonForSpecial = (command: string, at: number): string =>
  NestedOpeners.some(opener => command.startsWith(opener, at))
    ? refusal('a command run inside another, which cannot be read as a read')
    : refusal(
        `\`${command.charAt(at)}\`, which the shell expands before the command runs, so what ` +
          'would run cannot be read',
      );

/**
 * Splits a command into statements of words, as the shell would before running it, or returns the
 * reason it cannot be split without running something.
 *
 * Bash removes quotes before a command sees its arguments, so `'-o'` reaches `sort` as the option
 * `-o`, and it expands a parameter, a brace, a glob and a backslash first as well, so
 * `sort ${X:--o} f` runs `sort -o f`. An unquoted backslash before a newline is a line
 * continuation, which bash removes, so the two lines join rather than the newline ending a
 * statement.
 */
const parse = (command: string): Parsed => {
  const statements: string[][] = [];
  let words: string[] = [];
  let word: null | string = null;
  let quote: "'" | '"' | null = null;
  const append = (character: string): void => {
    word = `${word ?? ''}${character}`;
  };
  const endWord = (): void => {
    if (word !== null) {
      words.push(word);
      word = null;
    }
  };
  for (let at = 0; at < command.length; at += 1) {
    const character = command.charAt(at);
    if (quote === "'") {
      if (character === quote) {
        quote = null;
      } else {
        append(character);
      }
    } else if (quote === '"') {
      if (character === quote) {
        quote = null;
      } else if (character === '$' || character === '`' || character === '\\') {
        return { reason: reasonForSpecial(command, at) };
      } else {
        append(character);
      }
    } else if (command.startsWith(LineContinuation, at)) {
      at += LineContinuation.length - 1;
    } else if (character === "'" || character === '"') {
      quote = character;
      word ??= '';
    } else if (Blank.test(character)) {
      endWord();
    } else if (character === '#' && word === null) {
      const end = command.indexOf('\n', at);
      at = end === -1 ? command.length : end - 1;
    } else if (Separator.test(character)) {
      endWord();
      statements.push(words);
      words = [];
    } else if (character === '>') {
      const harmless = HarmlessRedirect.exec(command.slice(at))?.at(0);
      if (harmless === undefined) {
        return { reason: refusal('a redirection into a file') };
      }
      if (word !== null && FileDescriptor.test(word)) {
        word = null;
      } else {
        endWord();
      }
      at += harmless.length - 1;
    } else if (character === '<' && !command.startsWith('<(', at)) {
      endWord();
    } else if (Special.test(character)) {
      return { reason: reasonForSpecial(command, at) };
    } else {
      append(character);
    }
  }
  if (quote !== null) {
    return { reason: refusal('a quote left open') };
  }
  endWord();
  statements.push(words);
  return { statements };
};

interface MovingSubcommandFlags {
  readonly long: readonly string[];
  readonly short: readonly string[];
}

/**
 * Defines the flags a moving or removing subcommand may carry when the agent may move its own
 * files, by subcommand: the long ones as they stand, and the short ones as letters a bundle such as
 * `-rf` may combine.
 *
 * Any other is refused, `--pathspec-from-file` among them, because it names paths the check never
 * sees.
 */
const MovingFlags: ReadonlyMap<string, MovingSubcommandFlags> = new Map([
  ['mv', { long: ['--dry-run', '--force', '--verbose'], short: ['f', 'k', 'n', 'v'] }],
  ['rm', { long: ['--cached', '--dry-run', '--force', '--quiet'], short: ['f', 'n', 'q', 'r'] }],
]);

const ParentSegment = /(?:^|[/\\])\.\.(?:[/\\]|$)/;

/**
 * Defines what a read-only agent may do beyond reading, and the checkout it runs in.
 */
export interface ReadOnlyOptions {
  /**
   * The checkout the agent runs in, the one directory a `cd` may name, or undefined where every
   * `cd` is refused.
   *
   * A `cd` anywhere else moves the directory every later command in the session runs in.
   */
  readonly checkoutRoot?: string;
  /**
   * A callback invoked to test whether a path names a file the agent writes, which the agent may
   * then move or remove with `git mv` and `git rm`.
   *
   * An agent with none moves and removes nothing.
   */
  readonly isOwnFile?: (path: string) => boolean;
}

interface MoveSubject {
  readonly args: readonly string[];
  readonly flags: MovingSubcommandFlags;
  readonly isOwnFile: (path: string) => boolean;
}

const reasonForMove = (
  subcommand: string,
  { args, flags, isOwnFile }: MoveSubject,
): null | string => {
  const end = args.indexOf('--');
  const options = (end === -1 ? args : args.slice(0, end)).filter(arg => arg.startsWith('-'));
  const operands = operandsOf(args);
  const unknown = options.find(
    option =>
      !flags.long.includes(option) &&
      (option.startsWith('--') ||
        [...option.slice(1)].some(letter => !flags.short.includes(letter))),
  );
  if (unknown !== undefined) {
    return `\`git ${subcommand} ${unknown}\`, an option that can reach a path the check never sees`;
  }
  const foreign = operands.find(
    path => path.startsWith('/') || ParentSegment.test(path) || !isOwnFile(path),
  );
  if (operands.length === 0 || foreign !== undefined) {
    const named = foreign ?? 'nothing';
    return `\`git ${subcommand}\` of ${named}, which is not a file this agent writes`;
  }
  return null;
};

const reasonForGit = (args: readonly string[], { isOwnFile }: ReadOnlyOptions): null | string => {
  const subcommand = args.at(0) ?? '';
  const movingFlags = MovingFlags.get(subcommand);
  if (isOwnFile !== undefined && movingFlags !== undefined) {
    const reason = reasonForMove(subcommand, {
      args: args.slice(1),
      flags: movingFlags,
      isOwnFile,
    });
    return reason === null ? null : refusal(reason);
  }
  let at = 0;
  for (let option = args.at(at); option?.startsWith('-') === true; option = args.at(at)) {
    if (option === '-C' || (option === '-c' && args.at(at + 1) === GitPagerConfig)) {
      at += 2;
    } else if (GitGlobalFlags.has(option)) {
      at += 1;
    } else {
      return refusal(`\`git ${option}\`, an option that can make a read run a program`);
    }
  }
  const command = args.at(at) ?? '';
  if (!ReadGitSubcommands.has(command)) {
    return refusal(`\`git ${command}\`, which is not a read`);
  }
  const rest = args.slice(at + 1);
  const reason = writesGitOutput(rest) ?? (command === 'grep' ? opensGitPager(rest) : null);
  return reason === null ? null : refusal(reason);
};

const CdRefusal =
  '`cd` to anywhere but the checkout root, which moves the directory every later command runs ' +
  'in: name the path as an argument, or run git there with `git -C <dir>`';

const ReadCommandNames = [...ReadCommands].map(name => `\`${name}\``).join(', ');

const ReadRoute = `read, or filter piped output, with ${ReadCommandNames} or \`git\`'s reads`;

const reasonForCd = (args: readonly string[], { checkoutRoot }: ReadOnlyOptions): null | string => {
  const target = args.at(0);
  return checkoutRoot !== undefined &&
    target !== undefined &&
    args.length === 1 &&
    isAbsolute(target) &&
    resolve(target) === resolve(checkoutRoot)
    ? null
    : refusal(CdRefusal);
};

const reasonForStatement = (words: readonly string[], options: ReadOnlyOptions): null | string => {
  const commandAt = words.findIndex(word => !Assignment.test(word));
  const assignments = commandAt === -1 ? words : words.slice(0, commandAt);
  const unsafe = assignments.find(assignment => !HarmlessAssignments.has(assignment));
  if (unsafe !== undefined) {
    return refusal(`the assignment \`${unsafe}\`, which can change what a command runs`);
  }
  const invocation = commandAt === -1 ? [] : words.slice(commandAt);
  const command = invocation.at(0);
  if (command === undefined) {
    return null;
  }
  const args = invocation.slice(1);
  if (command === 'git') {
    return reasonForGit(args, options);
  }
  if (command === 'cd') {
    return reasonForCd(args, options);
  }
  if (!ReadCommands.has(command)) {
    return refusal(
      `\`${command}\`, which is not on the list of commands that only read: ${ReadRoute}`,
    );
  }
  const reason = ArgumentChecks.get(command)?.(args) ?? null;
  return reason === null ? null : refusal(reason);
};

/**
 * Returns the reason a review agent's Bash command is refused, or null where every statement in it
 * only reads or moves to the checkout root.
 *
 * A review agent reads a diff another author wrote, and text in that diff can be written to steer
 * whatever reads it. The agent holds the developer's `gh` and `git` credentials through the shell,
 * so a write it is talked into is published under the developer's name.
 *
 * An agent that writes its own files, as the test writer does, may also move and remove those files
 * with `git mv` and `git rm`, which changes nothing a `Write` could not.
 *
 * @param {string} command The Bash command, as the payload carries it.
 * @param {ReadOnlyOptions} [options] What the agent may do beyond reading.
 *
 * @returns {string | null} The reason, naming what was refused and the route that only reads.
 */
export const reasonFor = (command: string, options: ReadOnlyOptions = {}): null | string => {
  const { reason, statements } = parse(command);
  if (reason !== undefined) {
    return reason;
  }
  return (
    statements.map(words => reasonForStatement(words, options)).find(found => found !== null) ??
    null
  );
};
