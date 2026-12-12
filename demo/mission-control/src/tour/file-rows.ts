import type { OpenFile } from './plan.ts';

/**
 * Defines a drawn row of a file: one of its lines, or a count of the lines left out.
 */
export type FileRow = { count: number; kind: 'gap' } | { kind: 'line'; line: number };

/**
 * Returns the rows an open file of `count` lines shows in a panel `height` rows tall: the lines
 * from its top on, or its outline's lines with each gap between them counted.
 */
export const fileRows = (
  { outline, top }: Pick<OpenFile, 'outline' | 'top'>,
  count: number,
  height: number,
): FileRow[] => {
  if (outline === undefined) {
    return Array.from({ length: Math.max(0, Math.min(height, count - top + 1)) }, (_, index) => ({
      kind: 'line',
      line: top + index,
    }));
  }
  const lines = [...new Set(outline)].filter(line => line <= count).sort((a, b) => a - b);
  return [...lines, count + 1]
    .flatMap((line, index): FileRow[] => {
      const skipped = line - (lines[index - 1] ?? 0) - 1;
      return [
        ...(skipped > 0 ? [{ count: skipped, kind: 'gap' } as const] : []),
        ...(line > count ? [] : [{ kind: 'line', line } as const]),
      ];
    })
    .slice(0, height);
};
