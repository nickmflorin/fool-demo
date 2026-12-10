import type { InterdiffRead } from '@tooling/monorepo/model';

import {
  RangeDiffContextMarker,
  RangeDiffFileHeader,
  RangeDiffFileStatus,
  RangeDiffFunctionSeparator,
  RangeDiffHunkHeader,
  RangeDiffInnerLine,
  RangeDiffMarker,
  RangeDiffNonFileSections,
  RangeDiffPairLine,
  RangeDiffRenameSeparator,
} from './constants.mts';

const filePathsOf = (header: string): string[] =>
  header.replace(RangeDiffFileStatus, '').split(RangeDiffRenameSeparator);

const sectionPathsOf = (header: string): string[] => {
  const functionStart = header.indexOf(RangeDiffFunctionSeparator);
  const section = functionStart === -1 ? header : header.slice(0, functionStart);
  return RangeDiffNonFileSections.has(section) ? [] : filePathsOf(section);
};

const changedPathsOf = (lines: readonly string[]): string[] => {
  const changed = new Set<string>();
  let current: string[] = [];
  for (const line of lines) {
    const hunk = RangeDiffHunkHeader.exec(line)?.groups?.header;
    if (hunk !== undefined) {
      current = sectionPathsOf(hunk);
      continue;
    }
    const inner = RangeDiffInnerLine.exec(line)?.groups;
    if (inner === undefined) {
      continue;
    }
    const file = RangeDiffFileHeader.exec(inner.text)?.groups?.header;
    if (file !== undefined) {
      current = filePathsOf(file);
    }
    if (inner.marker !== RangeDiffContextMarker) {
      current.forEach(path => changed.add(path));
    }
  }
  return [...changed];
};

/**
 * Reads which files' patches differ between the two commits a `git range-diff` output pairs, or
 * that the output paired none.
 */
export const interdiffOf = (output: string): InterdiffRead => {
  const pairLineEnd = output.indexOf('\n');
  const marker = RangeDiffPairLine.exec(pairLineEnd === -1 ? output : output.slice(0, pairLineEnd))
    ?.groups?.marker;
  if (marker === RangeDiffMarker.Unchanged) {
    return { paired: true, paths: [] };
  }
  if (marker !== RangeDiffMarker.Changed) {
    return { paired: false };
  }
  return { paired: true, paths: changedPathsOf(output.split('\n').slice(1)) };
};
