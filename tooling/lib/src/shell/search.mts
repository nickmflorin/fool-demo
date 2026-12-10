import type { ShellToken } from './tokens.mts';

import {
  DoubleQuotedEscape,
  DoubleQuotedExpansion,
  FileReadingSearchFlags,
  LiteralQuotedWord,
  LongFlagWithAttachedValue,
  OptionProneGlobLead,
  SearchPatternFlags,
  SearchPrograms,
  ShellWordPart,
} from './constants.mts';
import { scanOf, TokenKind } from './tokens.mts';

const partMayExpand = ({ 0: part, index, input }: RegExpExecArray, text: string): boolean => {
  switch (part.charAt(0)) {
    case '"':
      return DoubleQuotedExpansion.test(part.slice(1, -1).replace(DoubleQuotedEscape, ''));
    case '$':
      return index < input.length - 1;
    case '*':
    case '?':
    case '[':
      return OptionProneGlobLead.test(text);
    case '`':
    case '{':
      return true;
    default:
      return false;
  }
};

const mayExpandToOptions = (token: ShellToken, source: string): boolean => {
  for (const part of source.matchAll(ShellWordPart)) {
    if (partMayExpand(part, token.text)) {
      return true;
    }
  }
  return false;
};

const claimsNoValue = (word: string | undefined, valuelessCluster: RegExp): boolean =>
  word === undefined ||
  !word.startsWith('-') ||
  valuelessCluster.test(word) ||
  LongFlagWithAttachedValue.test(word);

const flaggedIndexesOf = (options: readonly string[], valuelessCluster: RegExp): number[] => {
  const flagged: number[] = [];
  for (const [index, option] of options.entries()) {
    if (flagged.at(-1) === index) {
      continue;
    }
    if (
      SearchPatternFlags.has(option) &&
      claimsNoValue(options.slice(0, index).at(-1), valuelessCluster)
    ) {
      flagged.push(index + 1);
    }
  }
  return flagged;
};

const patternIndexesOf = (operands: readonly string[], valuelessCluster: RegExp): number[] => {
  if (operands.some(operand => FileReadingSearchFlags.has(operand))) {
    return [];
  }
  const terminator = operands.indexOf('--');
  const options = terminator === -1 ? operands : operands.slice(0, terminator);
  const flagged = flaggedIndexesOf(options, valuelessCluster);
  if (flagged.length > 0) {
    return flagged;
  }
  const positional = operands.findIndex(operand => !valuelessCluster.test(operand));
  if (positional === -1 || operands.at(positional)?.startsWith('-') !== false) {
    return [];
  }
  return options
    .slice(positional + 1)
    .every(option => !option.startsWith('-') || valuelessCluster.test(option))
    ? [positional]
    : [];
};

const patternTokensOf = (statement: readonly ShellToken[]): ShellToken[] => {
  const words = statement.filter(token => token.kind === TokenKind.Word);
  const program = SearchPrograms.find(candidate =>
    candidate.words.every((name, offset) => words.at(offset)?.text === name),
  );
  if (program === undefined) {
    return [];
  }
  const redirect = statement.findIndex(token => token.kind === TokenKind.Redirect);
  const reachable = new Set(redirect === -1 ? statement : statement.slice(0, redirect));
  const operands = words.slice(program.words.length);
  return patternIndexesOf(
    operands.map(token => token.text),
    program.valuelessCluster,
  ).flatMap(index => operands.slice(index, index + 1).filter(token => reachable.has(token)));
};

const statementsIn = (tokens: readonly ShellToken[]): ShellToken[][] => {
  const statements: ShellToken[][] = [[]];
  for (const token of tokens) {
    switch (token.kind) {
      case TokenKind.Redirect:
      case TokenKind.Stdin:
      case TokenKind.Word:
        statements.at(-1)?.push(token);
        break;
      case TokenKind.Separator:
        statements.push([]);
        break;
    }
  }
  return statements;
};

/**
 * Blanks every search pattern an `rg`, `grep` or `git grep` statement writes as a quoted literal,
 * leaving the rest of the command as written, or returns the command unchanged where it does not
 * parse.
 *
 * A statement holding any word the shell could expand into further arguments keeps its patterns as
 * written, because such a word can expand into a flag that makes the quoted pattern a path the
 * search reads.
 */
export const withoutSearchPatterns = (command: string): string => {
  const scan = scanOf(command);
  if (scan === null) {
    return command;
  }

  const sourceOf = (token: ShellToken): string => {
    const span = scan.spans.get(token);
    return span === undefined ? '' : command.slice(span.start, span.end);
  };
  return statementsIn(scan.tokens)
    .flatMap(statement =>
      statement.some(token => mayExpandToOptions(token, sourceOf(token)))
        ? []
        : patternTokensOf(statement),
    )
    .flatMap(token => {
      const span = scan.spans.get(token);
      return span !== undefined && LiteralQuotedWord.test(sourceOf(token)) ? [span] : [];
    })
    .toReversed()
    .reduce((text, { end, start }) => `${text.slice(0, start)} ${text.slice(end)}`, command);
};
