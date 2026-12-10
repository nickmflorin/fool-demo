import { basename } from 'node:path';

import type { Hook, PreToolUseOutput } from '@tooling/lib/claude-hooks';
import {
  advice,
  allowance,
  approvalPrompt,
  denial,
  field,
  stringField,
} from '@tooling/lib/claude-hooks';
import type { ShellRun, ShellToken } from '@tooling/lib/shell';
import { ShellCommand, TokenKind } from '@tooling/lib/shell';
import { GitHubApiRequest } from '@tooling/monorepo/model/github/tool-calls';

/**
 * Defines the Bash call {@link answerFor} decides a permission for.
 */
export interface GhApiQuestion {
  readonly command: string;
  readonly cwd: string;
  readonly mode: string;
}

interface WriteAnswerOptions {
  readonly mode: string;
  readonly reason: string;
}

interface RefusedRequest {
  readonly cause: string;
  readonly endpoint: string;
}

interface FilterGrammar {
  /**
   * Whether the filter takes a count as a bare `-N` word, the old form of `head -5` that both the
   * GNU and the BSD build still accept.
   */
  readonly acceptsNumericCount: boolean;
  readonly flags: ReadonlySet<string>;
  readonly maxOperands: (options: ReadonlySet<string>) => number;
  readonly valued: ReadonlyMap<string, number>;
}

interface FilterOptionRead {
  readonly grammar: FilterGrammar;
  readonly options: Set<string>;
}

const GhProgram = 'gh';

const ApiSubcommand = 'api';

const GhApiMention = /\bgh\b[\s\S]*\bapi\b/;

const DescriptorTarget = /^(?:\d+|-)$/;

const DescriptorDuplication = '>&';

const StdinOperand = '-';

const EndOfOptions = '--';

const LongOptionPrefix = '--';

const AnsiCQuote = "$'";

const ParameterReference = '$';

const BraceExpansion = /\{[^{}]*(?:,|\.\.)[^{}]*\}/;

const OptionOrBraceStart = /^[-{]/;

const NumericCount = /^-\d+$/;

const PatternOptions = new Set(['--regexp', '-e']);

const noOperands = (): number => 0;

/**
 * Counts the operands grep or rg may take without reading a file: the pattern, or none where `-e`
 * or `--regexp` supplies it.
 *
 * Given `-e` or `--regexp`, grep and rg read every positional word as a file.
 */
const patternOperands = (options: ReadonlySet<string>): number =>
  [...PatternOptions].some(option => options.has(option)) ? 0 : 1;

/**
 * Defines the text filters a read-only call may pipe `gh api` output through, with every option
 * each one is known to take.
 *
 * An option off the list fails the run, because an unknown option, or one that takes a value on one
 * platform and not on another, could hide a file operand as its value.
 */
const ReadOnlyFilters: ReadonlyMap<string, FilterGrammar> = new Map<string, FilterGrammar>([
  [
    'column',
    {
      acceptsNumericCount: false,
      flags: new Set(['--table', '-t', '-x']),
      maxOperands: noOperands,
      valued: new Map([
        ['--separator', 1],
        ['-c', 1],
        ['-s', 1],
      ]),
    },
  ],
  [
    'cut',
    {
      acceptsNumericCount: false,
      flags: new Set(['--complement', '--only-delimited', '-n', '-s']),
      maxOperands: noOperands,
      valued: new Map([
        ['--bytes', 1],
        ['--characters', 1],
        ['--delimiter', 1],
        ['--fields', 1],
        ['-b', 1],
        ['-c', 1],
        ['-d', 1],
        ['-f', 1],
      ]),
    },
  ],
  [
    'grep',
    {
      acceptsNumericCount: false,
      flags: new Set([
        '--color',
        '--colour',
        '--count',
        '--extended-regexp',
        '--fixed-strings',
        '--ignore-case',
        '--invert-match',
        '--line-number',
        '--line-regexp',
        '--no-filename',
        '--only-matching',
        '--quiet',
        '--silent',
        '--with-filename',
        '--word-regexp',
        '-E',
        '-F',
        '-H',
        '-c',
        '-h',
        '-i',
        '-n',
        '-o',
        '-q',
        '-s',
        '-v',
        '-w',
        '-x',
      ]),
      maxOperands: patternOperands,
      valued: new Map([
        ['--after-context', 1],
        ['--before-context', 1],
        ['--context', 1],
        ['--max-count', 1],
        ['--regexp', 1],
        ['-A', 1],
        ['-B', 1],
        ['-C', 1],
        ['-e', 1],
        ['-m', 1],
      ]),
    },
  ],
  [
    'head',
    {
      acceptsNumericCount: true,
      flags: new Set(),
      maxOperands: noOperands,
      valued: new Map([
        ['--bytes', 1],
        ['--lines', 1],
        ['-c', 1],
        ['-n', 1],
      ]),
    },
  ],
  [
    'jq',
    {
      acceptsNumericCount: false,
      flags: new Set([
        '--ascii-output',
        '--color-output',
        '--compact-output',
        '--exit-status',
        '--join-output',
        '--monochrome-output',
        '--null-input',
        '--raw-input',
        '--raw-output',
        '--raw-output0',
        '--seq',
        '--slurp',
        '--sort-keys',
        '--tab',
        '-C',
        '-M',
        '-R',
        '-S',
        '-a',
        '-c',
        '-e',
        '-j',
        '-n',
        '-r',
        '-s',
      ]),
      maxOperands: () => 1,
      valued: new Map([
        ['--arg', 2],
        ['--argjson', 2],
        ['--indent', 1],
      ]),
    },
  ],
  [
    'rg',
    {
      acceptsNumericCount: false,
      flags: new Set([
        '--case-sensitive',
        '--count',
        '--fixed-strings',
        '--ignore-case',
        '--invert-match',
        '--json',
        '--line-number',
        '--line-regexp',
        '--multiline',
        '--no-filename',
        '--no-line-number',
        '--only-matching',
        '--smart-case',
        '--word-regexp',
        '-F',
        '-N',
        '-S',
        '-U',
        '-c',
        '-i',
        '-n',
        '-o',
        '-s',
        '-v',
        '-w',
        '-x',
      ]),
      maxOperands: patternOperands,
      valued: new Map([
        ['--after-context', 1],
        ['--before-context', 1],
        ['--context', 1],
        ['--max-count', 1],
        ['--regexp', 1],
        ['--replace', 1],
        ['-A', 1],
        ['-B', 1],
        ['-C', 1],
        ['-e', 1],
        ['-m', 1],
        ['-r', 1],
      ]),
    },
  ],
  [
    'sort',
    {
      acceptsNumericCount: false,
      flags: new Set([
        '--general-numeric-sort',
        '--human-numeric-sort',
        '--ignore-case',
        '--numeric-sort',
        '--reverse',
        '--stable',
        '--unique',
        '--version-sort',
        '-V',
        '-b',
        '-f',
        '-g',
        '-h',
        '-n',
        '-r',
        '-s',
        '-u',
      ]),
      maxOperands: noOperands,
      valued: new Map([
        ['--field-separator', 1],
        ['--key', 1],
        ['-k', 1],
        ['-t', 1],
      ]),
    },
  ],
  [
    'tail',
    {
      acceptsNumericCount: true,
      flags: new Set(),
      maxOperands: noOperands,
      valued: new Map([
        ['--bytes', 1],
        ['--lines', 1],
        ['-c', 1],
        ['-n', 1],
      ]),
    },
  ],
  [
    'tr',
    {
      acceptsNumericCount: false,
      flags: new Set(['--complement', '--delete', '--squeeze-repeats', '-C', '-c', '-d', '-s']),
      maxOperands: () => 2,
      valued: new Map(),
    },
  ],
  [
    'uniq',
    {
      acceptsNumericCount: false,
      flags: new Set([
        '--count',
        '--ignore-case',
        '--repeated',
        '--unique',
        '-c',
        '-d',
        '-i',
        '-u',
      ]),
      maxOperands: noOperands,
      valued: new Map([
        ['--skip-chars', 1],
        ['--skip-fields', 1],
        ['-f', 1],
        ['-s', 1],
      ]),
    },
  ],
  [
    'wc',
    {
      acceptsNumericCount: false,
      flags: new Set(['--bytes', '--chars', '--lines', '--words', '-c', '-l', '-m', '-w']),
      maxOperands: noOperands,
      valued: new Map(),
    },
  ],
]);

const AllowReason =
  'Every command in the call is a read-only `gh api` request or a read-only text filter.';

const UnparsedReason =
  'The command may call `gh api`, but it could not be read confidently enough to tell a read ' +
  'from a write. Approve only if every `gh api` call in it only reads.';

const ReadShape =
  'A read uses GET or HEAD, sends no body (a GET sends its fields as query parameters), and a ' +
  'GraphQL read is one inline `query` field with no mutation.';

const writeReason = (refused: readonly RefusedRequest[]): string => {
  const causes = refused.map(({ cause, endpoint }) => `${endpoint} ${cause}`).join('; ');
  return (
    `The command calls \`gh api\` in a way that can change GitHub state: ${causes}. ` +
    `Approve only if that write was asked for. ${ReadShape}`
  );
};

/**
 * Counts the words a long option consumes after its own, or returns null where the filter does not
 * know it.
 *
 * A value attached after `=` consumes no further word, so counting one would turn the next operand
 * into a value and hide it.
 */
const longOptionWordsConsumed = (
  word: string,
  { grammar, options }: FilterOptionRead,
): null | number => {
  const equals = word.indexOf('=');
  const name = equals === -1 ? word : word.slice(0, equals);
  const arity = grammar.valued.get(name);
  options.add(name);
  if (equals !== -1) {
    return arity === 1 ? 0 : null;
  }
  if (arity !== undefined) {
    return arity;
  }
  return grammar.flags.has(name) ? 0 : null;
};

/**
 * Counts the words a cluster of short options consumes after its own, or returns null where the
 * filter does not know one of them.
 *
 * A cluster ending in a letter that takes a value takes the next word as that value, while a value
 * attached inside the cluster takes none, and a miscount would hide an operand or invent one.
 */
const shortOptionWordsConsumed = (
  word: string,
  { grammar, options }: FilterOptionRead,
): null | number => {
  if (grammar.acceptsNumericCount && NumericCount.test(word)) {
    return 0;
  }
  for (const [position, letter] of [...word.slice(1)].entries()) {
    const option = `-${letter}`;
    const arity = grammar.valued.get(option);
    options.add(option);
    if (arity !== undefined) {
      return position === word.length - 2 ? arity : arity - 1;
    }
    if (!grammar.flags.has(option)) {
      return null;
    }
  }
  return 0;
};

/**
 * Checks that a filter's arguments name no file, so it reads only its standard input.
 *
 * Claude Code skips its own path checks on a call a hook allows, so a file operand would read a
 * local file outside the checkout with no prompt.
 */
const readsOnlyThePipe = (args: readonly string[], grammar: FilterGrammar): boolean => {
  const read: FilterOptionRead = { grammar, options: new Set() };
  let operands = 0;
  let valuesToSkip = 0;
  let isPastOptions = false;
  for (const word of args) {
    if (valuesToSkip > 0) {
      valuesToSkip -= 1;
      continue;
    }
    if (isPastOptions || word === StdinOperand || !word.startsWith('-')) {
      operands += 1;
      continue;
    }
    if (word === EndOfOptions) {
      isPastOptions = true;
      continue;
    }
    const consumed = word.startsWith(LongOptionPrefix)
      ? longOptionWordsConsumed(word, read)
      : shortOptionWordsConsumed(word, read);
    if (consumed === null) {
      return false;
    }
    valuesToSkip = consumed;
  }
  return operands <= grammar.maxOperands(read.options);
};

const callsGhApi = (run: ShellRun): boolean =>
  run.words.slice(0, 1).some(word => basename(word) === GhProgram) &&
  run.words.at(1) === ApiSubcommand;

const mentionsGh = (run: ShellRun): boolean => run.words.some(word => basename(word) === GhProgram);

const isBareGhApiRun = (run: ShellRun): boolean =>
  run.words.at(0) === GhProgram && run.words.at(1) === ApiSubcommand;

const isReadOnlyFilterRun = (run: ShellRun): boolean =>
  run.words.slice(0, 1).some(program => {
    const grammar = ReadOnlyFilters.get(program);
    return grammar !== undefined && readsOnlyThePipe(run.words.slice(1), grammar);
  });

/**
 * Checks whether a run carries a word the shell expands past what the hook read: a `$` reference,
 * or a brace expansion that could add an operand.
 *
 * The shell expands braces into several words after the hook has counted them, so in a filter's
 * arguments one can add a file operand. In a `gh api` run the extra words are positionals `gh`
 * rejects, so there only a word starting with `-` or `{` counts.
 */
const expandsUnseen = (run: ShellRun): boolean => {
  const isGh = isBareGhApiRun(run);
  return run.words.some(
    word =>
      word.includes(ParameterReference) ||
      (BraceExpansion.test(word) && (!isGh || OptionOrBraceStart.test(word))),
  );
};

const isAllowedRun = (run: ShellRun): boolean =>
  run.depth === 0 &&
  run.stdin === null &&
  run.assignments.length === 0 &&
  !expandsUnseen(run) &&
  (isBareGhApiRun(run) || isReadOnlyFilterRun(run));

const writesOutput = (tokens: readonly ShellToken[]): boolean =>
  tokens.some(
    (token, index) =>
      token.kind === TokenKind.Redirect &&
      token.text.includes('>') &&
      !(
        token.text === DescriptorDuplication &&
        DescriptorTarget.test(tokens.at(index + 1)?.text ?? '')
      ),
  );

/**
 * Checks whether the call feeds a file into a command through a `<` redirect.
 *
 * @see {@link readsOnlyThePipe} for why the call may read no local file.
 */
const readsInput = (tokens: readonly ShellToken[]): boolean =>
  tokens.some(token => token.kind === TokenKind.Redirect && token.text.includes('<'));

const writeAnswer = ({ mode, reason }: WriteAnswerOptions): PreToolUseOutput => {
  switch (mode) {
    case 'deny':
      return denial(reason);
    case 'warn':
      return advice(reason);
    default:
      return approvalPrompt(reason);
  }
};

/**
 * Decides a Bash call that runs `gh api`, or returns null to leave it to the permission rules in
 * the settings. It answers a write as the mode sets, and puts a command it cannot read to the
 * developer.
 *
 * It allows the call only where every run in it is a bare `gh api` read or a read-only text filter,
 * none nested inside another or fed by standard input, and the call carries no command
 * substitution, environment assignment, `$` expansion, `$'…'` quoting, redirect to or from a file,
 * or brace word that could add an operand.
 *
 * Claude Code applies a hook's `allow` to the whole Bash call with no prompt, and never lets it
 * override a matching `ask` or `deny` rule, so whatever else an allowed call carries runs
 * unprompted too:
 *
 * 1. A chained command runs, as `gh api … && rm -rf ~` would.
 * 2. A path or a `PATH` assignment can put another program in place of `gh`.
 * 3. An unquoted heredoc expands `$(…)`.
 * 4. An output redirect writes a file, even on a GET.
 */
export const answerFor = ({ command, cwd, mode }: GhApiQuestion): null | PreToolUseOutput => {
  const parsed = ShellCommand.parse(command);
  if (!parsed.isExact) {
    return GhApiMention.test(command) ? approvalPrompt(UnparsedReason) : null;
  }
  const runs = parsed.runs({ cwd });
  if (runs.some(run => run.truncated && mentionsGh(run))) {
    return approvalPrompt(UnparsedReason);
  }
  const ghApiRuns = runs.filter(callsGhApi);
  if (ghApiRuns.length === 0) {
    return null;
  }
  const requests = ghApiRuns.flatMap(run => GitHubApiRequest.of(run, { command }) ?? []);
  if (requests.length < ghApiRuns.length) {
    return approvalPrompt(UnparsedReason);
  }
  const refused = requests.flatMap(request =>
    request.nonReadOnlyCause === null
      ? []
      : [{ cause: request.nonReadOnlyCause, endpoint: request.endpoint }],
  );
  if (refused.length > 0) {
    return writeAnswer({ mode, reason: writeReason(refused) });
  }
  const isOnlyReads =
    !command.includes(AnsiCQuote) &&
    parsed.statements.every(
      statement => statement.substitutions.length === 0 && statement.assignments.length === 0,
    ) &&
    runs.every(isAllowedRun) &&
    !writesOutput(parsed.tokens) &&
    !readsInput(parsed.tokens);
  return isOnlyReads ? allowance(AllowReason) : null;
};

/**
 * Decides the permission of a Bash call that runs `gh api` by whether its requests only read.
 *
 * A Claude Code permission rule cannot draw that line, because its `*` matches across spaces, so a
 * rule admitting a `gh api` read admits every write too.
 */
export const hook: Hook = (payload, context) => {
  if (context.mode === 'off') {
    return null;
  }
  const command = stringField(field(payload, 'tool_input'), 'command') ?? '';
  if (command === '') {
    return null;
  }
  return answerFor({ command, cwd: context.cwd, mode: context.mode });
};
