import ts from 'typescript';
import { IgnoreMaxLengthRegexPattern } from '@tooling/eslint/constants';

const TabWidth = 2;

const IgnoreMaxLengthPattern = new RegExp(IgnoreMaxLengthRegexPattern, 'u');

const UrlPattern = /[^:/?#]:\/\/[^?#]/u;
const DisableLinePattern = /eslint-disable-line\b.*max-len/u;
const DisableNextLinePattern = /eslint-disable-next-line\b.*max-len/u;
const DisableBlockPattern = /\/\*\s*eslint-disable\s[^*]*max-len/u;

/**
 * Defines one line of a source text and where it sits in that text.
 */
export interface LineSpan {
  /**
   * The offset in the text just past the line's last character, before its line break.
   */
  readonly end: number;
  /**
   * The line's number, counted from 1.
   */
  readonly number: number;
  /**
   * The offset in the text of the line's first character.
   */
  readonly start: number;
  /**
   * The line's text, without its line break.
   */
  readonly text: string;
}

/**
 * Splits a text into its lines at each `\n`, so a `\r` before one stays on its line.
 */
export const linesOf = (text: string): LineSpan[] => {
  const spans: LineSpan[] = [];
  let start = 0;
  let number = 1;
  for (const line of text.split('\n')) {
    spans.push({ end: start + line.length, number, start, text: line });
    start += line.length + 1;
    number++;
  }
  return spans;
};

const advance = (column: number, character: string): number =>
  character === '\t' ? column + TabWidth - (column % TabWidth) : column + 1;

/**
 * Measures a text in columns, counting each code point as one and advancing a tab to the next even
 * column.
 */
export const visualWidthOf = (text: string): number => {
  let column = 0;
  for (const character of text) {
    column = advance(column, character);
  }
  return column;
};

/**
 * Tests whether a line is exempt from the length limit by its text alone.
 */
export const isExemptLine = (line: string): boolean =>
  IgnoreMaxLengthPattern.test(line) || UrlPattern.test(line);

const regexLineNumbersOf = (file: ts.SourceFile): Set<number> => {
  const numbers = new Set<number>();

  const visit = (node: ts.Node): void => {
    if (node.kind === ts.SyntaxKind.RegularExpressionLiteral) {
      const first = file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
      const last = file.getLineAndCharacterOfPosition(node.end).line + 1;
      for (let number = first; number <= last; number++) {
        numbers.add(number);
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(file);
  return numbers;
};

/**
 * Lists the lines of a file wider than `width` that the length limit applies to, or none where a
 * block comment disables the limit anywhere in the file. An exempt line, a line holding a regular
 * expression literal, and a line a line or next-line disable comment covers are left out.
 */
export const overlongLinesOf = (file: ts.SourceFile, width: number): LineSpan[] => {
  if (DisableBlockPattern.test(file.text)) {
    return [];
  }
  const regexLines = regexLineNumbersOf(file);
  const lines = linesOf(file.text);
  return lines.filter(
    (line, index) =>
      visualWidthOf(line.text) > width &&
      !isExemptLine(line.text) &&
      !regexLines.has(line.number) &&
      !DisableLinePattern.test(line.text) &&
      !(index > 0 && DisableNextLinePattern.test(lines[index - 1].text)),
  );
};

/**
 * Finds the offset in the text of the first character of a line that ends past `width` columns, or
 * the offset where the line ends when it fits.
 */
export const crossingOffsetOf = (line: LineSpan, width: number): number => {
  let column = 0;
  let offset = line.start;
  for (const character of line.text) {
    column = advance(column, character);
    if (column > width) {
      return offset;
    }
    offset += character.length;
  }
  return offset;
};
