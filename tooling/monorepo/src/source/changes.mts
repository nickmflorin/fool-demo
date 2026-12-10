import { markdownBlockStartsOf } from '@tooling/lib/markdown';

import type ts from 'typescript';

import { isMarkdownPath, isScriptPath } from '../config/extensions.mts';

import { sourceFileOf, statementStartsOf } from './statements.mts';

/**
 * Defines the span of text a write changes, with the text the two versions share at the start and
 * at the end set aside.
 */
export interface ChangedSpan {
  /**
   * The offset in the earlier text one past the last character the write changes, matching
   * {@link ChangedSpan.end} in the later text.
   */
  readonly beforeEnd: number;
  /**
   * The offset one past the last character the write changes.
   */
  readonly end: number;
  /**
   * The offset of the first character the write changes.
   */
  readonly start: number;
}

/**
 * Finds the span of the text a write changes, with the common prefix and the common suffix of the
 * earlier and the later text set aside.
 */
export const changedSpanOf = (before: string, after: string): ChangedSpan => {
  const limit = Math.min(before.length, after.length);
  let start = 0;
  while (start < limit && before.charAt(start) === after.charAt(start)) {
    start += 1;
  }
  let shared = 0;
  while (
    shared < limit - start &&
    before.charAt(before.length - 1 - shared) === after.charAt(after.length - 1 - shared)
  ) {
    shared += 1;
  }
  return { beforeEnd: before.length - shared, end: after.length - shared, start };
};

const unitStartsOf = (text: string, repoPath: string): number[] => {
  if (isScriptPath(repoPath)) {
    return statementStartsOf(text, repoPath);
  }
  return isMarkdownPath(repoPath) ? markdownBlockStartsOf(text) : [0];
};

interface TouchedUnitsOptions {
  /**
   * The file before the write, or absent where the write creates it.
   */
  readonly before?: string;
  readonly repoPath: string;
}

/**
 * Reads the part of the file a write changes, in whole units: each top-level statement of a script,
 * with its leading comments and JSDoc, and each block of a markdown page, that the change overlaps.
 *
 * The units come from parsing the whole file the write leaves, so a line changed inside a JSDoc
 * block brings the block and the declaration beneath it, and a gate reading the units classifies
 * the line as it would in the file.
 */
export const touchedUnitsOf = (text: string, { before, repoPath }: TouchedUnitsOptions): string => {
  if (before === undefined) {
    return text;
  }
  const starts = unitStartsOf(text, repoPath);
  const { end, start } = changedSpanOf(before, text);
  const from = Math.max(...starts.filter(offset => offset <= start));
  const to = Math.min(text.length, ...starts.filter(offset => offset > from && offset >= end));
  return text.slice(from, to);
};

interface UnitSpan {
  readonly end: number;
  readonly isUnit: (statement: ts.Statement) => boolean;
  readonly repoPath: string;
  readonly start: number;
  readonly text: string;
}

const isSpanWithinUnits = ({ end, isUnit, repoPath, start, text }: UnitSpan): boolean => {
  const file = sourceFileOf(text, repoPath);
  const units = file.statements.filter(isUnit);
  return text
    .slice(start, end)
    .split('')
    .every((character, index) => {
      const offset = start + index;
      return (
        character.trim() === '' ||
        units.some(unit => unit.getStart(file) <= offset && offset < unit.end)
      );
    });
};

interface ChangesOnlyStatementsOptions extends TouchedUnitsOptions {
  readonly isUnit: (statement: ts.Statement) => boolean;
}

/**
 * Reports whether a write to a script changes something, and changes it only inside top-level
 * statements the given predicate accepts, in the file both before and after the write.
 */
export const changesOnlyStatements = (
  text: string,
  { before, isUnit, repoPath }: ChangesOnlyStatementsOptions,
): boolean => {
  if (!isScriptPath(repoPath)) {
    return false;
  }
  const previous = before ?? '';
  const { beforeEnd, end, start } = changedSpanOf(previous, text);
  return (
    text.slice(start, end).trim() + previous.slice(start, beforeEnd).trim() !== '' &&
    isSpanWithinUnits({ end, isUnit, repoPath, start, text }) &&
    isSpanWithinUnits({ end: beforeEnd, isUnit, repoPath, start, text: previous })
  );
};
