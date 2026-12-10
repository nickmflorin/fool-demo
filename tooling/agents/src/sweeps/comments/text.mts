import type { BodyMode } from './types.mts';

/**
 * Defines the kinds a comment line is classified into, which decide whether the reflow may move its
 * words.
 */
export type LineKind =
  | 'align'
  | 'blank'
  | 'diagram'
  | 'fence'
  | 'heading'
  | 'list'
  | 'prose'
  | 'quote'
  | 'tab'
  | 'table'
  | 'tag';

interface FillWidths {
  readonly first: number;
  readonly rest: number;
}

const TabPattern = /\t/g;
const BoxCharacterPattern = /[┌─│└├┐┘╔═╗╚╝┬┴┼▼▲►◄╭╮╯╰]/;
const BacktickSpanPattern = /(`+)[^`]*?\1/g;
const AlignmentPattern = /\S {2,}\S/;
const DiagramStartPattern = /^(\+-{2,}|-->|->|=>|<-|<=|\^{2,})/;
const WhitespacePattern = /\s+/g;
const LetterOrNumberPattern = /[\p{L}\p{N}]/gu;
const FencePattern = /^(```|~~~)/;
const TagLinePattern = /^@[A-Za-z]/;
const HeadingPattern = /^#{1,6}(\s|$)/;
const DangerousListMarkerPattern = /^([-*+]|\d{1,3}[.)])$/;
const DangerousPrefixPattern = /^[@#|>]/;
const DangerousDiagramPattern = /^(-->|->|=>|<-|\+--)/;
const DangerousMarkerPattern = /^(TODO|FIXME|XXX|HACK)\b/;
const DenseDiagramRatio = 0.35;
const DenseDiagramLength = 4;

/**
 * Defines the pattern of a list item line, capturing its indent, marker, spacing and text.
 */
export const ListPattern = /^( *)([-*+]|\d{1,3}[.)])( +)(\S.*)$/;

/**
 * Measures the display width of a text, counting a tab as two columns.
 */
export const width = (text: string): number => text.replace(TabPattern, '  ').length;

export const isBlank = (text: string): boolean => text.trim() === '';

/**
 * Replaces each backtick span of the text with letters of the same length.
 */
export const withoutBackticks = (text: string): string =>
  text.replace(BacktickSpanPattern, span => 'x'.repeat(span.length));

/**
 * Judges whether the text pads words apart with runs of spaces outside any backtick span.
 */
export const hasAlignment = (text: string): boolean =>
  AlignmentPattern.test(withoutBackticks(text.trim()));

const isDiagram = (text: string): boolean => {
  if (BoxCharacterPattern.test(text) || DiagramStartPattern.test(text)) {
    return true;
  }
  const dense = text.replace(WhitespacePattern, '');
  if (dense.length >= DenseDiagramLength) {
    const alphanumeric = (dense.match(LetterOrNumberPattern) ?? []).length;
    return alphanumeric / dense.length < DenseDiagramRatio;
  }
  return false;
};

export const lineKind = (line: string, mode: BodyMode): LineKind => {
  const trimmed = line.trimStart();
  const indent = line.length - trimmed.length;
  if (trimmed === '') {
    return 'blank';
  }
  if (line.includes('\t')) {
    return 'tab';
  }
  if (FencePattern.test(trimmed)) {
    return 'fence';
  }
  if (mode.tags && indent === 0 && TagLinePattern.test(trimmed)) {
    return 'tag';
  }
  if (trimmed.startsWith('|')) {
    return 'table';
  }
  if (HeadingPattern.test(trimmed)) {
    return 'heading';
  }
  if (trimmed.startsWith('>')) {
    return 'quote';
  }
  if (ListPattern.test(line)) {
    return 'list';
  }
  if (isDiagram(trimmed)) {
    return 'diagram';
  }
  return hasAlignment(trimmed) ? 'align' : 'prose';
};

export const indentOf = (text: string): number => text.length - text.trimStart().length;

/**
 * Judges whether a token would change the line's meaning, as a list marker, tag, heading, quote,
 * fence, directive or TODO marker, if a wrap placed it at the start of a line.
 */
export const isDangerous = (token: string): boolean =>
  DangerousListMarkerPattern.test(token) ||
  DangerousPrefixPattern.test(token) ||
  FencePattern.test(token) ||
  DangerousDiagramPattern.test(token) ||
  token.startsWith('eslint-') ||
  DangerousMarkerPattern.test(token);

const bracesBalanced = (text: string): boolean => {
  let depth = 0;
  for (const character of withoutBackticks(text)) {
    if (character === '{') {
      depth++;
    } else if (character === '}') {
      depth--;
      if (depth < 0) {
        return false;
      }
    }
  }
  return depth === 0;
};

const backtickRunLength = (text: string, start: number): number => {
  let length = 0;
  while (text[start + length] === '`') {
    length++;
  }
  return length;
};

const closingBacktickIndex = (text: string, openEnd: number, openLength: number): number => {
  let cursor = openEnd;
  while (cursor < text.length) {
    if (text[cursor] === '`') {
      const closeLength = backtickRunLength(text, cursor);
      if (closeLength === openLength) {
        return cursor;
      }
      cursor += closeLength;
    } else {
      cursor++;
    }
  }
  return -1;
};

/**
 * Splits the text into the space-separated tokens a wrap may move, keeping each backtick span and
 * each balanced brace group whole.
 */
export const tokenize = (text: string): string[] => {
  const groupBraces = bracesBalanced(text);
  const tokens: string[] = [];
  const { length } = text;
  let cursor = 0;
  while (cursor < length) {
    while (cursor < length && text[cursor] === ' ') {
      cursor++;
    }
    if (cursor >= length) {
      break;
    }
    const start = cursor;
    let depth = 0;
    while (cursor < length) {
      const character = text[cursor];
      if (character === '`') {
        const openLength = backtickRunLength(text, cursor);
        const close = closingBacktickIndex(text, cursor + openLength, openLength);
        cursor = close < 0 ? cursor + openLength : close + openLength;
        continue;
      }
      if (groupBraces && character === '{') {
        depth++;
      } else if (groupBraces && character === '}' && depth > 0) {
        depth--;
      } else if (character === ' ' && depth === 0) {
        break;
      }
      cursor++;
    }
    tokens.push(text.slice(start, cursor));
  }
  return tokens;
};

/**
 * Packs tokens greedily into lines of the given first and later widths, or returns null when no
 * wrap avoids starting a line with a dangerous token.
 */
export const fill = (tokens: readonly string[], widths: FillWidths): null | string[] => {
  const firstToken = tokens.at(0);
  const otherTokens = tokens.slice(1);
  if (firstToken === undefined) {
    return [];
  }
  const lines: string[] = [];
  let current = [firstToken];
  let currentWidth = width(firstToken);
  for (const token of otherTokens) {
    const available = lines.length === 0 ? widths.first : widths.rest;
    if (currentWidth + 1 + width(token) <= available) {
      current.push(token);
      currentWidth += 1 + width(token);
      continue;
    }
    if (isDangerous(token)) {
      const moved = current[current.length - 1];
      if (current.length < 2 || isDangerous(moved)) {
        return null;
      }
      lines.push(current.slice(0, -1).join(' '));
      current = [moved, token];
      currentWidth = width(moved) + 1 + width(token);
      if (currentWidth > widths.rest) {
        return null;
      }
      continue;
    }
    lines.push(current.join(' '));
    current = [token];
    currentWidth = width(token);
  }
  lines.push(current.join(' '));
  return lines;
};
