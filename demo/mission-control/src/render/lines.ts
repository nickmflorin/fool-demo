import type { Segment, Style } from './grid.ts';

import { chars, width } from './grid.ts';
import { Palette } from './theme.ts';

export type Line = Segment[];

export const Plain: Style = { fg: Palette.text };
export const Faint: Style = { fg: Palette.muted };

const Marked = /`[^`]+`|\*\*.+?\*\*/g;

/**
 * Sets text with its `code` and its **strong** words in bold and the marks dropped, as Claude Code
 * prints it.
 */
export const inline = (text: string, style: Style): Segment[] => {
  const parts: Segment[] = [];
  let from = 0;
  for (const match of text.matchAll(Marked)) {
    parts.push(
      { ...style, text: text.slice(from, match.index) },
      { ...style, bold: true, text: match[0].replaceAll(/`|\*\*/g, '') },
    );
    from = match.index + match[0].length;
  }
  return [...parts, { ...style, text: text.slice(from) }].filter(part => part.text !== '');
};

/**
 * Returns whether a line goes on from the one above it, under its lead.
 */
export const isContinued = (line: Line): boolean => /^ +$/.test(line.at(0)?.text ?? '');

/**
 * Breaks styled text into lines at spaces, the first beginning with `lead` and the rest under its
 * text.
 */
export const wrapLine = (lead: Segment, body: readonly Segment[], size: number): Line[] => {
  const indent = width(lead.text);
  const room = Math.max(1, size - indent);
  const cells = body.flatMap(({ text, ...style }) =>
    chars(text).map(character => ({ character, style })),
  );
  const lines: Line[] = [];
  let from = 0;
  do {
    let to = Math.min(cells.length, from + room);
    if (to < cells.length) {
      const space = cells.slice(from, to + 1).findLastIndex(cell => cell.character === ' ');
      to = space > 0 ? from + space : to;
    }
    const parts = cells.slice(from, to).reduce<Segment[]>((line, { character, style }) => {
      const last = line.at(-1);
      return last !== undefined && last.bold === style.bold && last.fg === style.fg
        ? [...line.slice(0, -1), { ...last, text: last.text + character }]
        : [...line, { ...style, text: character }];
    }, []);
    lines.push([lines.length === 0 ? lead : { text: ' '.repeat(indent) }, ...parts]);
    from = to;
    while (cells[from]?.character === ' ') {
      from += 1;
    }
  } while (from < cells.length);
  return lines;
};
