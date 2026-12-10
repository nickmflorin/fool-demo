const SeparatorOperators = ['&&', '||', ';', '|', '&', '\n', '(', ')'];

const RedirectOperator = /^(?:<<<|<>|<&|>&|>>|>\||&>>|&>|<|>)/;

const HeredocStart = /^<<(-?)[ \t]*(?:'([^']*)'|"([^"]*)"|\\?([^\s;&|<>()'"]+))/;

const LeadingTabs = /^\t+/;

const FileDescriptor = /^\d+$/;

const Whitespace = /\s+/;

const DoubleQuoteEscape = /\\([\n"$\\`])/g;

const TrailingNewline = /\n$/;

const HereStringOperator = '<<<';

const CommentBoundary = /[\s;&|()]/;

/**
 * Defines the kinds of token {@link shellScanOf} splits a command into.
 */
export const TokenKind = Object.freeze({
  Redirect: 'redirect',
  Separator: 'separator',
  Stdin: 'stdin',
  Word: 'word',
} as const);

export type TokenKind = (typeof TokenKind)[keyof typeof TokenKind];

/**
 * Defines one token of a shell command, as {@link shellScanOf} splits it.
 */
export interface ShellToken {
  readonly kind: TokenKind;
  /**
   * The inner text of each command substitution a word carries, which the shell runs as a command
   * of its own, or absent where the word carries none.
   */
  readonly substitutions?: readonly string[];
  /**
   * The token's text, with a word's quoting removed.
   */
  readonly text: string;
}

interface Heredoc {
  readonly delimiter: string;
  readonly stripsTabs: boolean;
}

const heredocOf = (match: RegExpExecArray): Heredoc => ({
  delimiter: match.slice(2).join(''),
  stripsTabs: match.at(1) === '-',
});

const heredocBodyEnd = (command: string, start: number, heredoc: Heredoc): number => {
  let lineStart = start;
  for (;;) {
    const newline = command.indexOf('\n', lineStart);
    const line = command.slice(lineStart, newline === -1 ? command.length : newline);
    if ((heredoc.stripsTabs ? line.replace(LeadingTabs, '') : line) === heredoc.delimiter) {
      return newline === -1 ? command.length : newline + 1;
    }
    if (newline === -1) {
      return -1;
    }
    lineStart = newline + 1;
  }
};

const afterHeredocs = (command: string, start: number, heredocs: readonly Heredoc[]): number =>
  heredocs.reduce(
    (position, heredoc) => (position === -1 ? -1 : heredocBodyEnd(command, position, heredoc)),
    start,
  );

const substitutionEnd = (command: string, start: number): number => {
  const heredocs: Heredoc[] = [];
  let depth = 1;
  let position = start;
  while (position !== -1 && position < command.length) {
    const char = command.charAt(position);
    const heredoc = char === '<' ? HeredocStart.exec(command.slice(position)) : null;
    if (char === '\\') {
      position += 2;
    } else if (command.startsWith("$'", position)) {
      position = ansiCQuotedEnd(command, position);
    } else if (char === "'" || char === '"' || char === '`') {
      position = quotedEnd(command, position);
    } else if (heredoc !== null) {
      heredocs.push(heredocOf(heredoc));
      position += heredoc[0].length;
    } else if (char === '\n') {
      position = afterHeredocs(command, position + 1, heredocs.splice(0));
    } else if (char === ')') {
      depth -= 1;
      position += 1;
      if (depth === 0) {
        return position;
      }
    } else {
      depth += char === '(' ? 1 : 0;
      position += 1;
    }
  }
  return -1;
};

const quotedEnd = (command: string, start: number): number => {
  const quote = command.charAt(start);
  if (quote === "'") {
    const close = command.indexOf("'", start + 1);
    return close === -1 ? -1 : close + 1;
  }
  let position = start + 1;
  while (position !== -1 && position < command.length) {
    const char = command.charAt(position);
    if (char === quote) {
      return position + 1;
    }
    if (char === '\\') {
      position += 2;
    } else if (quote === '"' && command.startsWith('$(', position)) {
      position = substitutionEnd(command, position + 2);
    } else {
      position += 1;
    }
  }
  return -1;
};

/**
 * Finds the end of an ANSI-C quoted word (`$'…'`) opening at a position, or returns -1 where it
 * never closes.
 *
 * Bash honors backslash escapes inside `$'…'`, `\'` included, where a plain single quote honors
 * none. A plain-quote scan would close such a word early at `\'`, so the real closing quote would
 * open a quote that never closes and swallow what follows it, such as `--no-verify`, into one word.
 */
const ansiCQuotedEnd = (command: string, start: number): number => {
  let position = start + 2;
  while (position < command.length) {
    const char = command.charAt(position);
    if (char === "'") {
      return position + 1;
    }
    position += char === '\\' ? 2 : 1;
  }
  return -1;
};

const wordPartEnd = (command: string, position: number): number => {
  if (command.startsWith("$'", position)) {
    return ansiCQuotedEnd(command, position);
  }
  if (command.startsWith('$(', position)) {
    return substitutionEnd(command, position + 2);
  }
  return quotedEnd(command, position);
};

/**
 * Finds the quote bash would still be inside at the end of a command, or returns null where every
 * quote closes.
 *
 * @param {string} command The command as the Bash tool received it.
 *
 * @returns {null | number}
 *   The index of the opening quote, from which the rest of the command reads as one word.
 */
export const unclosedQuoteOf = (command: string): null | number => {
  const heredocs: Heredoc[] = [];
  let position = 0;
  while (position !== -1 && position < command.length) {
    const char = command.charAt(position);
    const heredoc = char === '<' ? HeredocStart.exec(command.slice(position)) : null;
    if (char === '\\') {
      position += 2;
    } else if (command.startsWith("$'", position)) {
      const end = ansiCQuotedEnd(command, position);
      if (end === -1) {
        return position + 1;
      }
      position = end;
    } else if (char === "'" || char === '"') {
      const end = quotedEnd(command, position);
      if (end === -1) {
        return position;
      }
      position = end;
    } else if (char === '`') {
      position = quotedEnd(command, position);
    } else if (command.startsWith('$(', position)) {
      position = substitutionEnd(command, position + 2);
    } else if (command.startsWith(HereStringOperator, position)) {
      position += HereStringOperator.length;
    } else if (heredoc !== null) {
      heredocs.push(heredocOf(heredoc));
      position += heredoc[0].length;
    } else if (char === '\n') {
      position = afterHeredocs(command, position + 1, heredocs.splice(0));
    } else if (char === '#' && CommentBoundary.test(command.charAt(position - 1) || '\n')) {
      const newline = command.indexOf('\n', position);
      position = newline === -1 ? command.length : newline;
    } else {
      position += 1;
    }
  }
  return null;
};

const unquotedOf = (text: string): string => {
  if (text.startsWith('"')) {
    return text
      .slice(1, -1)
      .replace(DoubleQuoteEscape, (_escape, escaped: string) => (escaped === '\n' ? '' : escaped));
  }
  if (text.startsWith("$'")) {
    return text.slice(2, -1);
  }
  return text.startsWith("'") ? text.slice(1, -1) : text;
};

interface Span {
  readonly end: number;
  readonly start: number;
}

interface ShellScan {
  readonly spans: ReadonlyMap<ShellToken, Span>;
  readonly tokens: ShellToken[];
}

interface Substitution {
  readonly end: number;
  readonly inner: string;
}

const substitutionAt = (command: string, position: number): null | Substitution => {
  if (command.startsWith('$(', position)) {
    const end = substitutionEnd(command, position + 2);
    return end === -1 ? null : { end, inner: command.slice(position + 2, end - 1) };
  }
  if (command.charAt(position) === '`') {
    const end = quotedEnd(command, position);
    return end === -1 ? null : { end, inner: command.slice(position + 1, end - 1) };
  }
  return null;
};

const doubleQuotedSubstitutions = (command: string, { end, start }: Span): string[] => {
  const found: string[] = [];
  let position = start + 1;
  while (position < end - 1) {
    if (command.charAt(position) === '\\') {
      position += 2;
      continue;
    }
    const substitution = substitutionAt(command, position);
    if (substitution === null || substitution.end > end - 1) {
      position += 1;
    } else {
      found.push(substitution.inner);
      position = substitution.end;
    }
  }
  return found;
};

const substitutionsOf = (command: string, span: Span): string[] => {
  if (command.charAt(span.start) === '"') {
    return doubleQuotedSubstitutions(command, span);
  }
  const substitution = substitutionAt(command, span.start);
  return substitution === null ? [] : [substitution.inner];
};

const wordTokenOf = (text: string, substitutions: readonly string[]): ShellToken =>
  substitutions.length === 0
    ? { kind: TokenKind.Word, text }
    : { kind: TokenKind.Word, substitutions, text };

interface PendingHeredoc {
  readonly heredoc: Heredoc;
  readonly stdinIndex: null | number;
}

interface HeredocBodies {
  readonly bodies: ReadonlyMap<number, string>;
  readonly end: number;
}

const heredocBodyOf = (command: string, { end, start }: Span, heredoc: Heredoc): string =>
  command
    .slice(start, end)
    .replace(TrailingNewline, '')
    .split('\n')
    .slice(0, -1)
    .map(line => `${heredoc.stripsTabs ? line.replace(LeadingTabs, '') : line}\n`)
    .join('');

const heredocBodiesAfter = (
  command: string,
  start: number,
  pending: readonly PendingHeredoc[],
): HeredocBodies | null => {
  const bodies = new Map<number, string>();
  let position = start;
  for (const { heredoc, stdinIndex } of pending) {
    const end = heredocBodyEnd(command, position, heredoc);
    if (end === -1) {
      return null;
    }
    if (stdinIndex !== null) {
      bodies.set(stdinIndex, heredocBodyOf(command, { end, start: position }, heredoc));
    }
    position = end;
  }
  return { bodies, end: position };
};

const withHeredocBody = (token: ShellToken, body: string | undefined): ShellToken => {
  switch (token.kind) {
    case TokenKind.Redirect:
    case TokenKind.Separator:
    case TokenKind.Word:
      return token;
    case TokenKind.Stdin:
      return { ...token, text: body ?? token.text };
  }
};

/**
 * Splits a shell command as {@link shellScanOf} does, and records where in the command each word
 * sits, or returns null where a quote, a substitution or a heredoc is never closed.
 */
export const scanOf = (command: string): null | ShellScan => {
  const tokens: ShellToken[] = [];
  const spans = new Map<ShellToken, Span>();
  const bodies = new Map<number, string>();
  let heredocs: PendingHeredoc[] = [];
  let word: null | string = null;
  let wordStart = 0;
  let substitutions: string[] = [];
  let feedsHereString = false;
  let position = 0;
  const endWord = (): void => {
    if (word !== null) {
      const token = wordTokenOf(word, substitutions);
      spans.set(token, { end: position, start: wordStart });
      tokens.push(token);
      if (feedsHereString) {
        tokens.push({ kind: TokenKind.Stdin, text: word });
      }
      feedsHereString = false;
    }
    word = null;
    substitutions = [];
  };
  while (position < command.length) {
    if (word === null) {
      wordStart = position;
    }
    const char = command.charAt(position);
    const rest = command.slice(position);
    const redirect = RedirectOperator.exec(rest);
    const separator = SeparatorOperators.find(operator => command.startsWith(operator, position));
    if (
      char === "'" ||
      char === '"' ||
      char === '`' ||
      command.startsWith("$'", position) ||
      command.startsWith('$(', position)
    ) {
      const end = wordPartEnd(command, position);
      if (end === -1) {
        return null;
      }
      word = `${word ?? ''}${unquotedOf(command.slice(position, end))}`;
      substitutions = [...substitutions, ...substitutionsOf(command, { end, start: position })];
      position = end;
    } else if (char === '\\') {
      const escaped = command.charAt(position + 1);
      word = escaped === '\n' ? word : `${word ?? ''}${escaped}`;
      position += 2;
    } else if (redirect !== null) {
      const descriptor = word !== null && FileDescriptor.test(word) ? word : null;
      if (descriptor !== null) {
        word = null;
      }
      endWord();
      const feedsStdin = descriptor === null || Number(descriptor) === 0;
      const heredoc = HeredocStart.exec(rest);
      if (heredoc === null) {
        tokens.push({ kind: TokenKind.Redirect, text: redirect[0] });
        feedsHereString = feedsStdin && redirect[0] === '<<<';
      } else {
        heredocs.push({
          heredoc: heredocOf(heredoc),
          stdinIndex: feedsStdin ? tokens.length : null,
        });
        if (feedsStdin) {
          tokens.push({ kind: TokenKind.Stdin, text: '' });
        }
      }
      position += heredoc === null ? redirect[0].length : heredoc[0].length;
    } else if (separator !== undefined || char === ' ' || char === '\t') {
      endWord();
      if (separator !== undefined) {
        feedsHereString = false;
        tokens.push({ kind: TokenKind.Separator, text: separator });
      }
      if (separator === '\n') {
        const read = heredocBodiesAfter(command, position + 1, heredocs);
        if (read === null) {
          return null;
        }
        read.bodies.forEach((body, index) => bodies.set(index, body));
        heredocs = [];
        position = read.end;
      } else {
        position += separator?.length ?? 1;
      }
    } else if (char === '#' && word === null) {
      const newline = command.indexOf('\n', position);
      position = newline === -1 ? command.length : newline;
    } else {
      word = `${word ?? ''}${char}`;
      position += 1;
    }
  }
  endWord();
  return {
    spans,
    tokens: tokens.map((token, index) => withHeredocBody(token, bodies.get(index))),
  };
};

/**
 * Splits a shell command as {@link shellTokensOf} does, adding a `Stdin` token for each heredoc
 * body or here-string word that feeds standard input, inside the statement it feeds.
 */
export const shellScanOf = (command: string): null | ShellToken[] =>
  scanOf(command)?.tokens ?? null;

/**
 * Splits a shell command into its words, separators and redirect operators as the shell reads them,
 * with each word's quoting removed, or returns null where a quote, a substitution or a heredoc is
 * never closed.
 *
 * Splitting on whitespace would make each word of a quoted message a pathspec, so
 * `-m "fix the tooling bug"` would name files the commit does not carry and drop its staged set.
 */
export const shellTokensOf = (command: string): null | ShellToken[] =>
  shellScanOf(command)?.filter(token => token.kind !== TokenKind.Stdin) ?? null;

/**
 * Splits a command on whitespace alone, for a command {@link shellTokensOf} cannot parse.
 */
export const roughTokensOf = (command: string): ShellToken[] =>
  command
    .split(Whitespace)
    .filter(text => text !== '')
    .map(text => ({
      kind: SeparatorOperators.includes(text) ? TokenKind.Separator : TokenKind.Word,
      text,
    }));
