import type { OpenFile } from './plan.ts';
import type { TourSource } from './source.ts';
import type { TourTree, TreeRow } from './tree.ts';
import type { SceneView } from './view.ts';

import { Grid } from '../render/grid.ts';
import { Palette } from '../render/theme.ts';
import { plural } from '../words.ts';

import { commentLines } from './comments.ts';
import { fileRows } from './file-rows.ts';
import { fittedRows, scrolledRows } from './tree.ts';

/**
 * Defines the tour's screen. Its cells fill a 16:9 frame, a size up from Mission Control's, so code
 * reads at a film's size.
 */
export const TourColumns = 160;

export const TourRows = 48;

const TreeWidth = 41;

const Top = 2;

/**
 * Defines how many rows of an open file are on screen, under its path.
 */
export const FilePanelRows = TourRows - Top - 2;

/**
 * Defines the columns before a line's text: its mark, its number and a space on each side.
 */
const Gutter = 8;

/**
 * Cuts a line of code where the panel ends, however long its last word.
 */
const cutLine = (line: string, width: number): string => {
  const text = Array.from(line.replaceAll('\t', '  '));
  return text.length <= width ? text.join('') : `${text.slice(0, width - 1).join('')}…`;
};

const entryLabel = ({ isFolder, isOpen, name }: Extract<TreeRow, { kind: 'entry' }>): string =>
  isFolder ? `${isOpen ? '▾' : '▸'} ${name}/` : `  ${name}`;

const drawTreeRow = (grid: Grid, row: TreeRow, y: number, marked: ReadonlySet<string>): void => {
  const x = 2 + row.depth * 2;
  switch (row.kind) {
    case 'entry': {
      const isMarked = marked.has(row.path);
      if (isMarked) {
        grid.put(0, y, '┃', { fg: Palette.accent });
      }
      grid.put(x, y, cutLine(entryLabel(row), TreeWidth - 1 - x), {
        bold: isMarked,
        fg: isMarked ? Palette.accent : row.isFolder ? Palette.text : Palette.muted,
      });
      return;
    }
    case 'more':
      grid.put(x + 2, y, `… ${row.count} more`, { fg: Palette.muted });
  }
};

const drawFile = (grid: Grid, open: OpenFile, lines: readonly string[]): void => {
  const x = TreeWidth + 2;
  const w = TourColumns - x - 1;
  grid.put(x, Top, open.file, { bold: true, fg: Palette.text });
  const total = plural(lines.length, 'line');
  grid.put(TourColumns - 2 - total.length, Top, total, { fg: Palette.muted });
  grid.put(TreeWidth, Top + 1, `├${'─'.repeat(TourColumns - TreeWidth - 1)}`, {
    fg: Palette.accent,
  });
  const comments = commentLines(open.file, lines);

  const isLit = (line: number): boolean =>
    open.highlight.some(([first, last]) => line >= first && line <= last);

  fileRows(open, lines.length, FilePanelRows).forEach((row, index) => {
    const y = Top + 2 + index;
    switch (row.kind) {
      case 'gap':
        grid.put(x + Gutter, y, `⋯ ${plural(row.count, 'line')}`, { fg: Palette.muted });
        return;
      case 'line': {
        const lit = isLit(row.line);
        if (lit) {
          grid.put(x, y, '┃', { fg: Palette.accent });
        }
        grid.put(x + 2, y, String(row.line).padStart(4), {
          fg: lit ? Palette.accent : Palette.muted,
        });
        grid.put(x + Gutter, y, cutLine(lines[row.line - 1] ?? '', w - Gutter), {
          fg:
            lit || (open.highlight.length === 0 && !comments.has(row.line))
              ? Palette.text
              : Palette.muted,
        });
      }
    }
  });
};

/**
 * Draws one instant of a scene: the file tree on the left, and the open file beside it.
 */
export const drawTour = (
  title: string,
  view: SceneView,
  tree: TourTree,
  source: TourSource,
): Grid => {
  const grid = new Grid(TourColumns, TourRows);
  grid.segments(1, 0, [
    { bold: true, fg: Palette.text, text: 'MOTLEY FOOL DEMO' },
    { text: '   ' },
    { bold: true, fg: Palette.title, text: title },
  ]);
  grid.put(0, 1, '─'.repeat(TourColumns), { fg: Palette.accent });
  grid.vline(TreeWidth, 1, TourRows - 1, { fg: Palette.accent }, '┬');
  const height = TourRows - Top;
  const open = new Set(view.open);
  const rows =
    view.scrolled === null
      ? fittedRows(tree, open, new Set(view.pinned), height)
      : scrolledRows(tree, open, view.scrolled, height);
  const marked = new Set(view.marked);
  rows.forEach((row, index) => drawTreeRow(grid, row, Top + index, marked));
  if (view.file !== null) {
    drawFile(grid, view.file, source.read(view.file.file));
  }
  return grid;
};
