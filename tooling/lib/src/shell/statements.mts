/**
 * Defines the tokens that end one statement of a command line and open the next.
 */
export type CommandSeparator = '$(' | '&&' | '&' | ')' | ';' | '<(' | '>(' | '`' | '|' | '||';

/**
 * Defines the separators that make each stage of a pipeline a statement of its own, in the order
 * they are replaced.
 *
 * A backtick is deliberately not one. Commit and pull request bodies name this repository's scripts
 * in backticks constantly, and splitting on one makes every such mention a statement of its own,
 * matched as though it were a command.
 */
export const Separators = [
  '&&',
  '||',
  '$(',
  '&',
  ';',
  '|',
  ')',
] as const satisfies readonly CommandSeparator[];

/**
 * Defines the pattern matching the separators between the commands a shell runs as units of their
 * own, which is also what makes a call compound. A pipe joins two commands as surely as `&&` does,
 * and command substitution nests a third inside one, so each side is scanned on its own rather than
 * inheriting whatever the other side was allowed.
 *
 * The pattern splits without regard to quoting, which suits a scan for paths and never a reading of
 * which commands run; {@link ShellCommand} is the parse that honors quotes.
 *
 * The backtick is a separator because in a command naming a path it is only ever the shell's legacy
 * command substitution, and leaving it out would let a path inside such a substitution reach
 * another checkout unchecked.
 */
export const CommandSeparatorPattern = /&&|\|\||[;|\n]|\$\(|`/;

const LeadingAssignments = /^(\s*)([A-Za-z_][A-Za-z0-9_]*=\S*\s+)+/;

/**
 * Splits a command into one statement per line, each stripped of its leading environment
 * assignments, so that `LC_ALL=C sed -i …` shows a matcher its tool rather than the assignment.
 *
 * It favors practical coverage over shell parsing: a separator inside a quoted string still splits
 * the statement it sits in.
 *
 * @param {string} command The command line.
 * @param {readonly CommandSeparator[]} [separators=Separators]
 *   The tokens each replaced by a line break, in order, so a longer token is listed before a
 *   shorter one it contains.
 *
 * @returns {string[]} The statements, keeping any indentation and every empty one.
 */
export const statementsOf = (
  command: string,
  separators: readonly CommandSeparator[] = Separators,
): string[] =>
  separators
    .reduce((text, token) => text.replaceAll(token, '\n'), command)
    .split('\n')
    .map(statement => statement.replace(LeadingAssignments, '$1'));

const heredocDelimiterOf = (line: string): null | string => {
  const opener = line.indexOf('<<');
  if (opener === -1) {
    return null;
  }
  const rest = line.slice(opener + 2);
  if (rest.startsWith('<')) {
    return null;
  }

  const delimiter = rest
    .replace(/^-/, '')
    .trimStart()
    .replace(/\s[\s\S]*$/, '')
    .replaceAll("'", '')
    .replaceAll('"', '');
  return delimiter === '' ? null : delimiter;
};

/**
 * Returns the lines of a command with every heredoc body removed.
 *
 * A body is data: the body of `git commit -F - <<'MSG'` describes commands, and a prose line that
 * wrapped onto `head`, `cat` or `grep` would otherwise read as a statement. The opener stays, so
 * `cat <<EOF` is still read, and every line after the closing delimiter stays, so a command chained
 * past the heredoc is still read. A `<<<` here-string carries no body, and `<<-` and a quoted
 * delimiter close on the same token as a bare one.
 *
 * @param {readonly string[]} lines The command's lines.
 *
 * @returns {string[]} The lines outside every heredoc body.
 */
export const withoutHeredocBodies = (lines: readonly string[]): string[] => {
  const kept: string[] = [];
  let delimiter: null | string = null;
  for (const line of lines) {
    if (delimiter === null) {
      kept.push(line);
      delimiter = heredocDelimiterOf(line);
    } else if (line.trimStart() === delimiter) {
      delimiter = null;
    }
  }
  return kept;
};

/**
 * Quotes a value as one POSIX shell word, so it reaches the command as one argument whatever it
 * holds, a space or a quote included.
 *
 * @param {string} value The value to quote.
 *
 * @returns {string} The value in single quotes, each single quote inside it escaped.
 */
export const shellQuote = (value: string): string => `'${value.replaceAll("'", "'\\''")}'`;

/**
 * Defines the value a flag of a {@link CommandSpec} takes: true for a bare flag, a value or a list
 * of them for a flag that takes one, and false, null, undefined or an empty string to leave the
 * flag out, so a caller switches one off inline as `flag: condition ? value : null`.
 */
export type CommandFlagValue =
  | boolean
  | null
  | number
  | readonly (number | string)[]
  | string
  | undefined;

/**
 * Defines the words a command takes after its executable: its positional arguments, its flags in
 * the order the record lists them, and the rest, which follows a `--`.
 */
export interface CommandSpec {
  readonly args?: readonly (null | string | undefined)[];
  readonly flags?: Readonly<Record<string, CommandFlagValue>>;
  readonly rest?: readonly string[];
}

/**
 * Defines one word of a command, marked by whether it is a value.
 *
 * Quoting is decided by where a word came from rather than by its text, so a positional argument or
 * a value that starts with `--` is still quoted and never reaches the shell as a flag.
 */
interface CommandWord {
  readonly isValue: boolean;
  readonly text: string;
}

const isPresent = <T extends number | string>(value: null | T | undefined): value is T =>
  value !== null && value !== undefined && value !== '';

const flagWordOf = (key: string): CommandWord => ({
  isValue: false,
  text: key.length === 1 ? `-${key}` : `--${key}`,
});

const flagWordsOf = (key: string, value: CommandFlagValue): readonly CommandWord[] => {
  if (typeof value === 'boolean') {
    return value ? [flagWordOf(key)] : [];
  }

  const values: readonly (null | number | string | undefined)[] =
    typeof value === 'object' && value !== null ? value : [value];
  return values.flatMap(element =>
    isPresent(element) ? [flagWordOf(key), { isValue: true, text: String(element) }] : [],
  );
};

const commandWordsOf = ({ args = [], flags = {}, rest = [] }: CommandSpec): CommandWord[] => [
  ...args.flatMap(arg => (isPresent(arg) ? [{ isValue: true, text: arg }] : [])),
  ...Object.entries(flags).flatMap(([key, value]) => flagWordsOf(key, value)),
  ...(rest.length === 0
    ? []
    : [{ isValue: false, text: '--' }, ...rest.map(path => ({ isValue: true, text: path }))]),
];

/**
 * Builds a command as one line of shell text, the form a check records as its command.
 */
export const shellCommand = (executable: string, spec: CommandSpec): string =>
  [
    executable,
    ...commandWordsOf(spec).map(word => (word.isValue ? shellQuote(word.text) : word.text)),
  ].join(' ');
