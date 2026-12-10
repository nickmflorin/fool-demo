import ts from 'typescript';

import type { StringRun } from './chains.mts';
import type { LineSpan } from './lines.mts';
import type { Formatter } from './settle.mts';

import { sourceFileOf } from '../../../../sweeps/index.mts';

import { runsOf } from './chains.mts';
import { crossingOffsetOf, overlongLinesOf, visualWidthOf } from './lines.mts';
import { settleRun } from './settle.mts';

/**
 * Defines an overlong line the split step left as it was, and the reason.
 */
export interface QueueEntry {
  /**
   * The line's number, counted from 1.
   */
  readonly line: number;
  readonly path: string;
  readonly reason: string;
}

/**
 * Defines the file text a step rewrites and the formatter each rewrite is passed through.
 */
export interface StepInput {
  readonly formatter: Formatter;
  readonly path: string;
  readonly text: string;
  /**
   * The column no line may end past.
   */
  readonly width: number;
}

/**
 * Defines the text the split step produced and the overlong lines it left.
 */
export interface SplitResult {
  /**
   * The reason the file is refused, or null; where it is set, `text` is the input unchanged.
   */
  readonly failed: null | string;
  readonly queue: readonly QueueEntry[];
  /**
   * The number of string runs split.
   */
  readonly split: number;
  readonly text: string;
}

const isInComment = (file: ts.SourceFile, offset: number): boolean => {
  const visit = (node: ts.Node): boolean => {
    const ranges = ts.getLeadingCommentRanges(file.text, node.pos) ?? [];
    if (ranges.some(range => range.pos <= offset && offset < range.end)) {
      return true;
    }
    return node.pos <= offset && offset < node.end && node.getChildren(file).some(visit);
  };
  return visit(file);
};

const isInJsxText = (file: ts.SourceFile, offset: number): boolean => {
  const visit = (node: ts.Node): boolean =>
    node.getStart(file) <= offset &&
    offset < node.end &&
    (ts.isJsxText(node) || node.getChildren(file).some(visit));
  return visit(file);
};

const runIndexAt = (runs: readonly StringRun[], file: ts.SourceFile, offset: number): number => {
  let found = -1;
  let foundSpan = Number.POSITIVE_INFINITY;
  runs.forEach((run, index) => {
    for (const literal of run.literals) {
      const start = literal.getStart(file);
      const span = literal.end - start;
      if (start <= offset && offset < literal.end && span < foundSpan) {
        found = index;
        foundSpan = span;
      }
    }
  });
  return found;
};

const ClosingPunctuationPattern = /^[\s;,)\]}]*$/u;

const runIndexEndingLine = (
  runs: readonly StringRun[],
  file: ts.SourceFile,
  line: LineSpan,
): number =>
  runs.findIndex(run =>
    run.literals.some(
      literal =>
        literal.getStart(file) < line.end &&
        literal.end > line.start &&
        literal.end <= line.end &&
        ClosingPunctuationPattern.test(file.text.slice(literal.end, line.end)),
    ),
  );

/**
 * Finds the run whose longest literal starts on the line, where that literal is longer than the
 * line's overflow, so that splitting it can bring the line under the width.
 *
 * A test title followed by `, async () => {` crosses the width after the string, inside the
 * callback, so neither the crossing offset nor a closing-punctuation tail names the string that
 * pushed the line over.
 */
const runIndexLongestOnLine = (
  runs: readonly StringRun[],
  file: ts.SourceFile,
  line: LineSpan,
  width: number,
): number => {
  const overflow = visualWidthOf(line.text) - width;
  let found = -1;
  let foundSpan = 0;
  runs.forEach((run, index) => {
    for (const literal of run.literals) {
      const start = literal.getStart(file);
      if (start < line.start || start >= line.end) {
        continue;
      }
      const span = Math.min(literal.end, line.end) - start;
      if (span > foundSpan) {
        found = index;
        foundSpan = span;
      }
    }
  });
  return foundSpan > overflow ? found : -1;
};

const runIndexForLine = (
  runs: readonly StringRun[],
  file: ts.SourceFile,
  line: LineSpan,
  offset: number,
  width: number,
): number => {
  const containing = runIndexAt(runs, file, offset);
  if (containing !== -1) {
    return containing;
  }
  const ending = runIndexEndingLine(runs, file, line);
  return ending === -1 ? runIndexLongestOnLine(runs, file, line, width) : ending;
};

const outsideReasonOf = (file: ts.SourceFile, offset: number): string => {
  if (isInJsxText(file, offset)) {
    return 'jsx-text';
  }
  return isInComment(file, offset) ? 'comment' : 'not-a-string';
};

/**
 * Splits each string run that carries a line past the width into a chain of pieces that fit,
 * cutting a lone literal into at least two, and queues every overlong line it cannot shorten.
 */
export const splitStep = async ({
  formatter,
  path,
  text,
  width,
}: StepInput): Promise<SplitResult> => {
  const file = sourceFileOf(text, path);
  const runs = runsOf(file);
  const queue: QueueEntry[] = [];
  const targets = new Map<number, number>();
  for (const line of overlongLinesOf(file, width)) {
    const offset = crossingOffsetOf(line, width);
    const index = runIndexForLine(runs, file, line, offset, width);
    if (index === -1) {
      queue.push({ line: line.number, path, reason: outsideReasonOf(file, offset) });
      continue;
    }
    const { skip } = runs[index];
    if (skip !== null) {
      queue.push({ line: line.number, path, reason: skip });
      continue;
    }
    if (!targets.has(index)) {
      targets.set(index, line.number);
    }
  }
  let current = text;
  let split = 0;
  for (const [index, line] of [...targets].sort(([left], [right]) => left - right)) {
    const result = await settleRun({
      formatter,
      index,
      minimumPieces: runs[index].literals.length === 1 ? 2 : 1,
      path,
      text: current,
      width,
    });
    if (result.kind === 'failed') {
      return { failed: result.reason, queue, split: 0, text };
    }
    if (result.kind === 'settled') {
      current = result.text;
      split++;
    } else {
      queue.push({ line, path, reason: result.kind === 'skip' ? result.reason : 'unchanged' });
    }
  }
  return { failed: null, queue, split, text: current };
};
