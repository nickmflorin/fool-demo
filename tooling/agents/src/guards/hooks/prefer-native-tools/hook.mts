import type { Hook, PreToolUseOutput } from '@tooling/lib/claude-hooks';
import {
  advice,
  approvalPrompt,
  denial,
  field,
  settingOr,
  stringField,
  withoutTrailingNewlines,
} from '@tooling/lib/claude-hooks';
import type { CommandSeparator } from '@tooling/lib/shell';
import { statementsOf, withoutHeredocBodies } from '@tooling/lib/shell';

/**
 * Defines the separators that make a command compound, which a denial has to explain.
 *
 * A permission decision applies to the whole Bash call, so one flagged segment stops every other
 * one. A bare `|` is absent because a pipeline is one statement, and only its head is inspected.
 */
const CompoundSeparator = /&&|\|\||;|\$\(|`/;

/**
 * Defines the sentence a denial of a compound command opens with.
 *
 * Left unsaid, a blocked chain has been read as the separator having failed, and the surviving
 * parts re-run as separate calls, which hit this hook again and cost a turn.
 */
const CompoundNote =
  'Blocked the WHOLE Bash call: a compound command is decided as one unit, so one flagged ' +
  'segment stops every segment and NOTHING ran. The separator and the shell are fine — do not ' +
  're-run the surviving parts as separate Bash calls, they hit this same hook. Reissue the ' +
  'flagged part with the tool named next and leave the rest of the chain as it was. ';

/**
 * Defines the token that marks a flagged read, search or one-liner as deliberate.
 *
 * The token is honored only in deny mode and only on a command an advisory tier flagged, so it can
 * never turn an allowlisted command into a prompt, and the destructive tiers ignore it.
 */
const ExemptToken = /# native-tool-exempt\s*$/;

/**
 * Defines the tokens that open a statement once replaced by a line break, in the order they are
 * replaced. The tokens `$(`, `<(` and `>(` open a substitution whose body is inspected as a
 * statement of its own, while a bare `(` does not, so a parenthesized word inside a quoted string
 * stays mid-line.
 */
const StatementBreaks = [
  '||',
  '$(',
  '<(',
  '>(',
  '&',
  ';',
  ')',
  '`',
] as const satisfies readonly CommandSeparator[];

/**
 * Defines the runner wrappers stripped ahead of a one-liner, at a statement head or after a pipe,
 * so `npx tsx -e …` is steered like its bare form. A wrapper carrying its own flags still slips.
 */
const RunnerWrappers =
  /(^|[|])(\s*)((pnpm\s+exec|pnpm\s+dlx|npm\s+exec|npx|bunx|yarn\s+dlx|yarn\s+exec)\s+)+/g;

/**
 * Defines the in-place edit shapes, which deny whatever the mode says: `sed -i` reports success
 * whether or not it matched anything, so advice delivered after it ran protects nothing.
 */
const InPlaceEditShapes: readonly RegExp[] = [
  /(^|[|&;]) *sed +([^|&;]* )?-i\S*(\s|$)/,
  /(^|[|&;]) *sed +([^|&;]* )?--in-place([=\s]|$)/,
  /(^|[|&;]) *perl +([^|]* )?-[A-Za-z0-9]*i/,
];

/**
 * Defines the script-shadowed `yarn prettier` shapes, which deny whatever the mode says.
 *
 * Bare `yarn prettier` and every `yarn prettier:<suffix>` resolve a script that reads only its own
 * flags, so a path argument is ignored and every file under the directory it runs from is checked
 * or rewritten.
 */
const ShadowedPrettierShapes: readonly RegExp[] = [
  /(^|[|&;]) *yarn +(workspace +\S+ +)?(run +)?prettier(:[\w-]+)*\s+(-|[^\s|&<>]*[./])/,
];

/**
 * Defines the interpreter one-liner shapes, which are advisory rather than denied.
 *
 * A one-liner does exactly what its author wrote, so it has no misfiring shape to block, and the
 * sanctioned alternative (a real script file) reaches just as far, so a denial would relocate the
 * same code one file away rather than contain it. This hook steers tool selection; it is no
 * sandbox.
 */
const OneLinerShapes: readonly RegExp[] = [
  /(^|[|&;]) *python[0-9.]* +([^|&;]* )?-c(\s|$)/,
  /(^|[|&;]) *node +([^|&;]* )?(-e|--eval)([\s=]|$)/,
  /(^|[|&;]) *perl +([^|&;]* )?-[A-Za-z0-9]*[eE](\s|$)/,
  /(^|[|&;]) *ruby +([^|&;]* )?-e(\s|$)/,
  /(^|[|&;]) *(tsx|ts-node) +([^|&;]* )?-e(\s|$)/,
];

/**
 * Defines a `sed` statement whose flag cluster suppresses auto-printing, which makes it a read or a
 * search; a transform without `-n` prints to stdout and is left alone.
 */
const SedReadShape = /^sed\s+-[A-Za-z]*n/;

/**
 * Defines a `sed -n` whose expression opens on a `/` address, which makes it a search rather than a
 * line-range read.
 */
const SedSearchShape = /sed\s+-[A-Za-z]*n[A-Za-z]*\s+['"]?\//;

/**
 * Defines the `grep` statements that search: a pattern after the flags, or any token after a `--`
 * separator, so `grep --help` and `grep --version` stay clean. The command `git grep` is never
 * matched, since its head is `git`.
 */
const GrepSearchShapes: readonly RegExp[] = [
  /^(grep|egrep|fgrep)(\s+-\S+)*\s+[^-]/,
  /^(grep|egrep|fgrep)(\s+\S+)*\s--\s+\S/,
];

/**
 * Defines the repair idiom `$(git rev-parse --show-toplevel)`, which is rewritten to a sentinel
 * before the command is split into statements, since the splitter breaks on `$(` and would leave a
 * `cd` back to the root looking like one away from it.
 */
const ToplevelSubstitution = /"?\$\(\s*git\s+rev-parse\s+--show-toplevel\s*\)"?/g;

/**
 * Replaces each quoted span of a command that contains a newline with `""`, leaving an unterminated
 * quote as written.
 *
 * A regex cannot tell the quote that opens a span from the one that closes it, so it pairs one
 * span's closing quote with the next span's opening quote and blanks a real `cd` between them.
 */
const withoutMultilineQuotes = (command: string): string => {
  let result = '';
  let index = 0;
  while (index < command.length) {
    const quote = command.charAt(index);
    if (quote !== '"' && quote !== "'") {
      result += quote;
      index += 1;
      continue;
    }
    let end = index + 1;
    while (end < command.length && command.charAt(end) !== quote) {
      end += quote === '"' && command.charAt(end) === '\\' ? 2 : 1;
    }
    if (end >= command.length) {
      return result + command.slice(index);
    }
    const span = command.slice(index, end + 1);
    result += span.includes('\n') ? '""' : span;
    index = end + 1;
  }
  return result;
};

const ChangeDirectoryShape = /^\(?\s*cd(?:\s+(.*))?$/;
/**
 * Defines an unexpanded `$CLAUDE_PROJECT_DIR` or `${CLAUDE_PROJECT_DIR}` as a `cd` target, which
 * passes as a return to the root.
 *
 * Claude Code itself suggests `cd "$CLAUDE_PROJECT_DIR"` as the repair when the working directory
 * drifts, and the hook reads the command before the shell expands it, so the variable never equals
 * the root and would otherwise be denied as a move away from it.
 */
const ProjectDirectoryVariable = /^\$\{?CLAUDE_PROJECT_DIR\}?$/;

/**
 * Defines the reason a `cd` away from the checkout root is denied with, whatever the mode says.
 *
 * The Bash tool's working directory persists across calls and a subagent starts in it, so one `cd`
 * into a subdirectory moves every later command and dispatched agent below the root, and a hook
 * judging the checkout from that directory refuses a legitimate write. A `cd` back to the root is
 * how a drifted directory is repaired, so it passes, while `cd -` is denied because it returns to a
 * directory the hook cannot see.
 */
const ChangeDirectoryReason =
  "Never 'cd' away from the checkout root: the Bash working directory persists across calls and " +
  'every dispatched agent starts in it, so one cd moves every later command below the root. Run ' +
  "a workspace script as 'yarn workspace <name> <script>', a dependency's binary as 'yarn " +
  "workspace <name> exec <binary>', git as 'git -C <dir> …', and any other command through its " +
  "own directory flag (for example 'make -C <dir>'). A cd back to the root, bare 'cd', 'cd " +
  '"$(git rev-parse --show-toplevel)"\' or \'cd "$CLAUDE_PROJECT_DIR"\', is how a drifted ' +
  'directory is repaired and passes.';

const InPlaceEditReason =
  "Use the Edit/Write tool for in-place edits, not 'sed -i'/'perl -i' — no permission prompt and " +
  'reversible.';

const ShadowedPrettierReason =
  "'yarn prettier' and every 'yarn prettier:*' script — and the identical 'yarn run' and 'yarn " +
  "workspace <w>' spellings — resolve the SCRIPT, which runs 'prettier-all' or " +
  "'prettier-changed', a runner that reads only its own flags (--write, --cache, " +
  '--outside-workspaces), so any other argument, a path included, is ignored and every file, or ' +
  'every changed file, under the directory it runs from (the WHOLE repo, at the root) is checked ' +
  "or rewritten. Use 'yarn exec prettier', which skips script resolution: yarn exec prettier " +
  '--write --ignore-path ./.prettierignore --ignore-unknown <files>. Every one of these scripts ' +
  'run with no arguments is fine.';

const OneLinerReason =
  "Interpreter one-liners ('python3 -c'/'node -e'/'perl -e'/'ruby -e'/'tsx -e') are steered away " +
  'here in favour of faster, structured tools — use jq (or gh --jq) for JSON, the Edit/Write ' +
  "tool for file changes, or write a real script file and run that. In deny mode, '# " +
  "native-tool-exempt' downgrades the block to a human approval for genuine multi-step " +
  'aggregation no shell/JSON tool can do.';

const OneLinerExemptReason =
  "Explicit '# native-tool-exempt' on an interpreter one-liner. Approve only for genuine " +
  'multi-step aggregation no shell/JSON tool can do.';

const ShellReadExemptReason =
  "Explicit '# native-tool-exempt' on a shell file-op. Approve only if the Read tool or rg " +
  'genuinely cannot do this.';

const SedSearchReason =
  "Use rg to search files, not 'sed -n /re/p' — a pattern-address print is a search, not a range " +
  'read.';

const SedRangeReason =
  "Use the Read tool (offset/limit) to read a file, not 'sed -n' line-range printing.";

const GrepReason =
  'Use rg (ripgrep) to search files, not shell grep — most flags carry over (-n, -i, -l, -c, -e, ' +
  '-f), faster, allowlisted. Note: rg skips .gitignored/hidden files by default; add -uuu to ' +
  'search everything.';

/**
 * Returns the reason a `cat`, `head` or `tail` read is steered to the Read tool, naming the escape
 * token where the read is a bulk load: one Read call per file is the wrong trade at dozens of
 * files, and an agent never told about the token pays that cost instead.
 *
 * @param {string} head
 *   The statement's pipeline head, left-trimmed and opening on the tool and a space.
 */
const fileReadReason = (head: string): string => {
  const tool = head.slice(0, head.indexOf(' '));

  const files = head
    .trim()
    .split(/\s+/)
    .slice(1)
    .filter(arg => !arg.startsWith('-'));

  if (files.length >= 2 || files.some(file => /[*?]/.test(file))) {
    return (
      `Use the Read tool (offset/limit) to read a file, not '${tool}' — and read the files in ` +
      'parallel rather than in sequence. If this is a genuine bulk load where one call per file ' +
      "is the wrong trade, append '# native-tool-exempt' to mark it deliberate; in deny mode " +
      'that downgrades the block to a human approval prompt.'
    );
  }
  return `Use the Read tool (offset/limit) to read a file, not '${tool}'.`;
};

/**
 * Returns why one statement reads or searches files in the shell, or undefined where it does not.
 *
 * Only the pipeline head receives file arguments, so a filter downstream of a `|` reads stdin and
 * is never flagged. A head feeding stdin from a heredoc or a here-string has nothing to Read, but a
 * `<<` inside a quoted search pattern has no whitespace before it and is still a search.
 *
 * @param {string} statement One line of the normalized command.
 *
 * @returns {string | undefined} The reason, naming the tool to use.
 */
export const shellReadReasonOf = (statement: string): string | undefined => {
  const pipe = statement.indexOf('|');
  const head = (pipe === -1 ? statement : statement.slice(0, pipe)).trimStart();
  if (/\s<</.test(head)) {
    return undefined;
  }
  if (head.startsWith('sed -')) {
    if (!SedReadShape.test(head)) {
      return undefined;
    }
    return SedSearchShape.test(head) ? SedSearchReason : SedRangeReason;
  }
  if (/^(cat|head|tail) /.test(head)) {
    return fileReadReason(head);
  }
  if (/^(grep|egrep|fgrep) /.test(head) && GrepSearchShapes.some(shape => shape.test(head))) {
    return GrepReason;
  }
  return undefined;
};

const isChangeDirectoryAwayFromRoot = (statement: string, root: string | undefined): boolean => {
  const match = ChangeDirectoryShape.exec(statement.trim());
  if (match === null) {
    return false;
  }

  const words = (match.at(1) ?? '')
    .replace(/\s+#.*$/, '')
    .split(/\s+/)
    .filter(word => word !== '' && word !== '--' && !/^-[LPe@]+$/.test(word));

  const target = (words[0] ?? '').replace(/^(["'])(.*)\1$/, '$2');
  if (target === '' || target === '@root') {
    return false;
  }
  const bare = target.replace(/\/+$/, '');
  if (ProjectDirectoryVariable.test(bare)) {
    return false;
  }
  return bare !== root?.replace(/\/+$/, '');
};

const anyLineMatches = (shapes: readonly RegExp[], text: string): boolean =>
  text.split('\n').some(line => shapes.some(shape => shape.test(line)));

/**
 * Decides what the hook answers for one Bash command, or returns null where it passes silently.
 *
 * The destructive shapes deny whatever the mode says, the `yarn prettier` one before any advisory
 * shape so a chained one-liner cannot end the decision on advice, and so does a `cd` away from the
 * checkout root. The advisory shapes follow the mode: `off` silences them, `deny` blocks them (or
 * asks, where the command carries the escape token), and every other value lets the command through
 * with the advice attached.
 *
 * The `cd` check reads the command through {@link withoutMultilineQuotes}, because a line starting
 * with `cd ` inside a multi-line quoted argument, such as a commit message, is text and would
 * otherwise be denied as a directory change in every mode.
 *
 * @param {string} command The Bash command.
 * @param {string} mode The configured mode.
 * @param {string} [checkoutRoot]
 *   The checkout's root, which a `cd` may return to; where it is omitted, every `cd` naming a
 *   directory is denied.
 *
 * @returns {PreToolUseOutput | null} The answer, or null for none.
 */
export const answerForCommand = (
  command: string,
  mode: string,
  checkoutRoot?: string,
): null | PreToolUseOutput => {
  const refuse = (reason: string): PreToolUseOutput =>
    denial(CompoundSeparator.test(command) ? `${CompoundNote}${reason}` : reason);

  const statements = withoutTrailingNewlines(
    withoutHeredocBodies(
      statementsOf(command.replace(ToplevelSubstitution, '@root'), StatementBreaks),
    ).join('\n'),
  );

  if (anyLineMatches(InPlaceEditShapes, statements)) {
    return refuse(InPlaceEditReason);
  }
  if (anyLineMatches(ShadowedPrettierShapes, statements)) {
    return refuse(ShadowedPrettierReason);
  }
  const directoryStatements = withoutTrailingNewlines(
    withoutHeredocBodies(
      statementsOf(
        withoutMultilineQuotes(command).replace(ToplevelSubstitution, '@root'),
        StatementBreaks,
      ),
    ).join('\n'),
  );

  if (
    directoryStatements.split('\n').some(line => isChangeDirectoryAwayFromRoot(line, checkoutRoot))
  ) {
    return refuse(ChangeDirectoryReason);
  }
  if (mode === 'off') {
    return null;
  }
  const isExempt = mode === 'deny' && command.split('\n').some(line => ExemptToken.test(line));

  const flag = (reason: string, exemptReason: string): PreToolUseOutput => {
    if (isExempt) {
      return approvalPrompt(exemptReason);
    }
    return mode === 'deny' ? refuse(reason) : advice(reason);
  };

  const unwrapped = statements
    .split('\n')
    .map(line => line.replace(RunnerWrappers, '$1$2'))
    .join('\n');

  if (anyLineMatches(OneLinerShapes, unwrapped)) {
    return flag(OneLinerReason, OneLinerExemptReason);
  }
  for (const statement of statements.split('\n')) {
    const reason = shellReadReasonOf(statement);
    if (reason !== undefined) {
      return flag(reason, ShellReadExemptReason);
    }
  }
  return null;
};

/**
 * Answers a Bash call that reads, searches or edits files in the shell with the native tool to use
 * instead, and lets any other call through silently.
 */
export const hook: Hook = (payload, context) => {
  const command = withoutTrailingNewlines(
    stringField(field(payload, 'tool_input'), 'command') ?? '',
  );
  return command === ''
    ? null
    : answerForCommand(command, settingOr(context.mode, 'warn'), context.checkoutRoot);
};
