import type { Atom } from './atoms.mts';
import type { StringRun } from './chains.mts';
import type { ChainLayout } from './layout.mts';
import type ts from 'typescript';

import { sourceFileOf } from '../../../../sweeps/index.mts';

import { atomsOfLiteral } from './atoms.mts';
import {
  cookedOf,
  cookedOfChainText,
  isRightOfPlus,
  leadingSubstitutionCountOfChainText,
  needsParentheses,
  runsOf,
  substitutionCountOf,
} from './chains.mts';
import { chainTextOf, piecesOf } from './layout.mts';
import { visualWidthOf } from './lines.mts';

/**
 * Defines the formatter a file's text is passed through after each rewrite, resolving to the
 * formatted text.
 */
export type Formatter = (text: string) => Promise<string>;

/**
 * Defines the string run to settle and the file text it sits in.
 */
export interface SettleInput {
  readonly formatter: Formatter;
  /**
   * The run's position among the runs {@link runsOf} lists for `text`.
   */
  readonly index: number;
  /**
   * The fewest pieces the run may be cut into.
   */
  readonly minimumPieces: number;
  readonly path: string;
  readonly text: string;
  /**
   * The column no line may end past.
   */
  readonly width: number;
}

/**
 * Defines the outcome of settling one string run.
 */
export type SettleResult =
  | { readonly kind: 'failed'; readonly reason: string }
  | { readonly kind: 'settled'; readonly text: string }
  | { readonly kind: 'skip'; readonly reason: string }
  | { readonly kind: 'unchanged' };

const MaxRounds = 4;

const lineStartAt = (text: string, offset: number): number =>
  text.lastIndexOf('\n', offset - 1) + 1;

const lineEndAt = (text: string, offset: number): number => {
  const end = text.indexOf('\n', offset);
  return end === -1 ? text.length : end;
};

const columnAt = (text: string, offset: number): number =>
  visualWidthOf(text.slice(lineStartAt(text, offset), offset));

const isOneLine = (text: string, start: number, end: number): boolean =>
  !text.slice(start, end).includes('\n');

interface LayoutInput {
  readonly file: ts.SourceFile;
  readonly minimumPieces: number;
  readonly run: StringRun;
  readonly width: number;
}

const runSubstitutionCountOf = (run: StringRun): number =>
  run.literals.reduce((count, literal) => count + substitutionCountOf(literal), 0);

/**
 * Tests whether a run's replacement may be wrapped in parentheses, so its layout leaves room for
 * them.
 *
 * Under ECMAScript's `+`, the left operand's conversion to a primitive (`Symbol.toPrimitive`,
 * `valueOf`, `toString`) runs after the right operand is evaluated, so the grouping decides whether
 * a non-string operand before the run is converted before or after a template substitution's side
 * effects.
 */
const mayParenthesize = (run: StringRun): boolean => {
  if (run.lone) {
    return needsParentheses(run.node);
  }
  const total = runSubstitutionCountOf(run);
  return isRightOfPlus(run.node) && total > 0 && substitutionCountOf(run.node) === total;
};

/**
 * Builds the text that replaces a run with its chain, parenthesized where the grouping needs it, or
 * null where no grouping keeps a non-string operand before the run in the same place relative to
 * the run's template substitutions.
 *
 * Under ECMAScript's `+`, the left operand's conversion to a primitive (`Symbol.toPrimitive`,
 * `valueOf`, `toString`) runs after the right operand is evaluated, so the grouping decides whether
 * that conversion runs before or after a template substitution's side effects.
 */
const replacementOf = (run: StringRun, chain: string): null | string => {
  if (run.lone) {
    return needsParentheses(run.node) ? `(${chain})` : chain;
  }
  if (!isRightOfPlus(run.node)) {
    return chain;
  }
  const leading = substitutionCountOf(run.node);
  if (leadingSubstitutionCountOfChainText(chain) === leading) {
    return chain;
  }
  return leading === runSubstitutionCountOf(run) ? `(${chain})` : null;
};

const layoutOf = ({ file, minimumPieces, run, width }: LayoutInput): ChainLayout => {
  const { text } = file;
  const wrapping = mayParenthesize(run) ? 1 : 0;
  const firstColumn = columnAt(text, run.start) + wrapping;
  const secondStart = run.literals.at(1)?.getStart(file);
  const continuationColumn =
    secondStart !== undefined && !isOneLine(text, run.start, secondStart)
      ? columnAt(text, secondStart)
      : firstColumn;
  return {
    continuationColumn,
    firstColumn,
    lastTrailing: visualWidthOf(text.slice(run.end, lineEndAt(text, run.end))) + wrapping,
    minimumPieces,
    width,
  };
};

const atomsOfRun = (run: StringRun, file: ts.SourceFile): Atom[] | string => {
  const atoms: Atom[] = [];
  for (const literal of run.literals) {
    const result = atomsOfLiteral(literal, file);
    if (result.kind === 'skip') {
      return result.reason;
    }
    atoms.push(...result.atoms);
  }
  return atoms;
};

const fitsOnItsLine = (text: string, run: StringRun, width: number): boolean =>
  isOneLine(text, run.start, run.end) &&
  visualWidthOf(text.slice(lineStartAt(text, run.start), lineEndAt(text, run.end))) <= width;

/**
 * Cuts one string run into a chain whose pieces fit the width once the file is formatted, or skips
 * it where the run cannot be cut to fit or its layout keeps changing from one format to the next.
 * The result is `failed` where the run is lost after a format or the chain would change its value.
 *
 * Where a non-string operand precedes the run, the chain keeps that operand's original grouping
 * against the run's template substitutions, in parentheses where it must, and the run is skipped
 * as `evaluation-order` where no grouping keeps it.
 */
export const settleRun = async (input: SettleInput): Promise<SettleResult> => {
  const { formatter, index, minimumPieces, path, width } = input;
  let current = input.text;
  const seen = new Set<string>([current]);
  for (let round = 0; round < MaxRounds; round++) {
    const file = sourceFileOf(current, path);
    const run = runsOf(file).at(index);
    if (run === undefined) {
      return { kind: 'failed', reason: `string run ${String(index)} was lost after formatting` };
    }
    if (round > 0 && run.literals.length >= minimumPieces && fitsOnItsLine(current, run, width)) {
      return { kind: 'settled', text: current };
    }
    const atoms = atomsOfRun(run, file);
    if (typeof atoms === 'string') {
      return { kind: 'skip', reason: atoms };
    }
    const layout = layoutOf({ file, minimumPieces, run, width });
    const pieces = piecesOf(atoms, layout);
    if (pieces.kind === 'skip') {
      return pieces;
    }
    const chain = chainTextOf(pieces.pieces, layout.continuationColumn);
    const replacement = replacementOf(run, chain);
    if (replacement === null) {
      return { kind: 'skip', reason: 'evaluation-order' };
    }
    if (replacement === current.slice(run.start, run.end)) {
      return round === 0 ? { kind: 'unchanged' } : { kind: 'settled', text: current };
    }
    if (cookedOfChainText(chain) !== cookedOf(run.literals, file)) {
      return {
        kind: 'failed',
        reason: `string run ${String(index)} would change its value at offset ${String(run.start)}`,
      };
    }
    const formatted = await formatter(
      current.slice(0, run.start) + replacement + current.slice(run.end),
    );
    if (seen.has(formatted)) {
      return { kind: 'skip', reason: 'unstable' };
    }
    seen.add(formatted);
    current = formatted;
  }
  return { kind: 'skip', reason: 'unstable' };
};
