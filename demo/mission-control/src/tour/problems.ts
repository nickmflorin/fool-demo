import type { OpenFile, TourPlan } from './plan.ts';
import type { TourSource } from './source.ts';

import { fileRows } from './file-rows.ts';
import { tourTree } from './tree.ts';

const problemsOfFile = (
  { file, highlight, outline, top }: OpenFile,
  source: TourSource,
  height: number,
): string[] => {
  if (!source.files.includes(file)) {
    return [`${file} is not a tracked file`];
  }
  const count = source.read(file).length;
  const shown = new Set(
    fileRows({ outline, top }, count, height).flatMap(row =>
      row.kind === 'line' ? [row.line] : [],
    ),
  );
  return [
    ...[top, ...highlight.flat(), ...(outline ?? [])]
      .filter(line => line > count)
      .map(line => `${file} has ${count} lines, so no line ${line}`),
    ...highlight
      .filter(([first, last]) => last < first)
      .map(([first, last]) => `${file}: the range ${first} to ${last} runs backwards`),
    ...highlight
      .filter(([first, last]) => first <= last && last <= count && !shown.has(first))
      .map(([first, last]) => `${file}: lines ${first} to ${last} are marked but not on screen`),
  ];
};

/**
 * Finds everything a plan asks for that a film cannot show: an entry the repository does not track,
 * a line past a file's end or out of view in a file panel `height` rows tall, a cue out of order.
 */
export const problemsOf = (plan: TourPlan, source: TourSource, height: number): string[] => {
  const folders = tourTree(source.files);
  const tracked = new Set(source.files);
  return plan.scenes.flatMap(({ cues, id, seconds }) =>
    cues.flatMap(({ at, cue, open, tree }, index) =>
      [
        ...(at > seconds ? [`starts at ${at} s, after the scene's end`] : []),
        ...(at < (cues[index - 1]?.at ?? 0) ? ['starts before the cue ahead of it'] : []),
        ...(tree?.expand ?? [])
          .filter(path => !folders.has(path))
          .map(path => `${path} is not a tracked folder`),
        ...(tree?.highlight ?? [])
          .filter(path => !folders.has(path) && !tracked.has(path))
          .map(path => `${path} is not tracked`),
        ...(open === undefined ? [] : problemsOfFile(open, source, height)),
      ].map(problem => `scene ${id}, ${cue}: ${problem}`),
    ),
  );
};
