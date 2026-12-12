import { terminalColors } from './theme.ts';

export interface Style {
  bg?: string;
  bold?: boolean;
  fg?: string;
  /**
   * Struck through: a finding that has been fixed.
   */
  strike?: boolean;
}

export interface Segment extends Style {
  text: string;
}

interface Cell {
  ch: string;
  style: Style;
}

const sameStyle = (a: Style, b: Style): boolean =>
  a.fg === b.fg && a.bg === b.bg && a.bold === b.bold && a.strike === b.strike;

export const chars = (text: string): string[] => Array.from(text);

export const width = (text: string): number => chars(text).length;

/**
 * The text cut to `size` columns with an ellipsis, at the last word break when one is near, so no word is cut in half.
 */
const shorten = (list: string[], size: number): string => {
  if (size === 1) {
    return '…';
  }
  const kept = list.slice(0, size - 1);
  const space = list[size - 1] === ' ' ? kept.length : kept.lastIndexOf(' ');
  const cut = space >= Math.max(3, Math.floor(size * 0.3)) ? kept.slice(0, space) : kept;
  while (cut.length > 0 && /[\s,:;·—-]/.test(cut[cut.length - 1]!)) {
    cut.pop();
  }
  return `${cut.join('')}…`;
};

/**
 * Shortens text to a width by cutting its middle, so its start and its outcome both stay: the part after the last
 * arrow is kept whole where it fits, and otherwise the end is.
 */
export const cutMiddle = (text: string, size: number): string => {
  const list = chars(text);
  if (list.length <= size) {
    return text;
  }
  if (size <= 8) {
    return shorten(list, size);
  }
  const arrow = text.lastIndexOf(' → ');
  if (arrow <= 0) {
    return shorten(list, size);
  }
  const tail = chars(text.slice(arrow));
  // The outcome after the arrow is kept whole or not at all: a piece of a word reads as nothing.
  if (tail.length > size - 6) {
    return shorten(list, size);
  }
  const head = list.slice(0, size - tail.length - 1);
  return `${head.join('').trimEnd()}…${tail.join('')}`;
};

/**
 * Fits segments to a width by cutting the middle of one of them, the one that carries the detail, rather than the end.
 */
export const squeeze = (segments: Segment[], size: number, index: number): Segment[] => {
  const total = segments.reduce((sum, part) => sum + width(part.text), 0);
  const target = segments[index];
  if (total <= size || target === undefined) {
    return segments;
  }
  const room = width(target.text) - (total - size);
  return room < 4
    ? segments
    : segments.map((part, at) =>
        at !== index
          ? part
          : // A segment that ends in a space keeps it, so it stays apart from the next one.
            part.text.endsWith(' ')
            ? { ...part, text: `${cutMiddle(part.text.trimEnd(), room - 1)} ` }
            : { ...part, text: cutMiddle(part.text, room) },
      );
};

export const fit = (text: string, size: number): string => {
  if (size <= 0) {
    return '';
  }
  const list = chars(text);
  if (list.length <= size) {
    return text + ' '.repeat(size - list.length);
  }
  const short = shorten(list, size);
  return short + ' '.repeat(size - width(short));
};

/**
 * The text broken into lines of at most `size` columns at word breaks; a word longer than a line is cut.
 */
export const wrap = (text: string, size: number): string[] => {
  if (size <= 0) {
    return [];
  }
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(part => part !== '')) {
    const next = line === '' ? word : `${line} ${word}`;
    if (width(next) <= size) {
      line = next;
    } else {
      if (line !== '') {
        lines.push(line);
      }
      line = width(word) <= size ? word : clip(word, size);
    }
  }
  if (line !== '') {
    lines.push(line);
  }
  return lines;
};

export const clip = (text: string, size: number): string => {
  if (size <= 0) {
    return '';
  }
  const list = chars(text);
  return list.length <= size ? text : shorten(list, size);
};

/**
 * What a click on a part of the frame does.
 */
export type HitAction =
  | { id: string; kind: 'agent' }
  | { kind: 'back' }
  | { index: number; kind: 'menu' }
  | { index: number; kind: 'profile' }
  | { index: number; kind: 'scenario' }
  | { index: number; kind: 'tab'; panel: string }
  | { kind: 'panel'; panel: string }
  | { kind: 'seek'; w: number; x: number }
  | { kind: 'title'; panel: string };

/**
 * A clickable part of the frame, with the words the footer shows while the pointer is over it.
 */
export interface HitTarget {
  action: HitAction;
  h: number;
  hint: string;
  w: number;
  x: number;
  y: number;
}

export class Grid {
  readonly cells: Cell[][];
  /**
   * The first column of the footer's right-hand block (chips, clock, progress), once the footer is drawn.
   */
  footerRight: null | number = null;
  /**
   * The pull request `o` opens on GitHub from this frame: the one a pause point is about, else the one in focus.
   */
  pullRequest: null | number = null;
  /**
   * The clickable parts of the frame, in drawing order: a later one lies on top.
   */
  readonly targets: HitTarget[] = [];

  constructor(
    readonly cols: number,
    readonly rows: number,
    base: Style = {},
  ) {
    this.cells = Array.from({ length: rows }, () =>
      Array.from({ length: cols }, () => ({ ch: ' ', style: { ...base } })),
    );
  }

  box(x: number, y: number, w: number, h: number, style: Style): void {
    this.put(x, y, `┌${'─'.repeat(w - 2)}┐`, style);
    for (let row = y + 1; row < y + h - 1; row += 1) {
      this.put(x, row, '│', style);
      this.put(x + w - 1, row, '│', style);
    }
    this.put(x, y + h - 1, `└${'─'.repeat(w - 2)}┘`, style);
  }

  charAt(x: number, y: number): string {
    return this.cells[y]?.[x]?.ch ?? ' ';
  }

  /**
   * Records a clickable part of the frame.
   */
  hit(x: number, y: number, w: number, h: number, action: HitAction, hint: string): void {
    if (w > 0 && h > 0) {
      this.targets.push({ action, h, hint, w, x, y });
    }
  }

  hline(x: number, y: number, w: number, left: string, right: string, style: Style): void {
    this.put(x, y, `${left}${'─'.repeat(Math.max(0, w - 2))}${right}`, style);
  }

  paint(x: number, y: number, size: number, style: Style): void {
    if (y < 0 || y >= this.rows) {
      return;
    }
    for (let column = Math.max(0, x); column < Math.min(this.cols, x + size); column += 1) {
      const cell = this.cells[y]![column]!;
      cell.style = { ...cell.style, ...style };
    }
  }

  put(x: number, y: number, text: string, style: Style = {}): number {
    if (y < 0 || y >= this.rows) {
      return x + width(text);
    }
    let column = x;
    for (const ch of chars(text)) {
      if (column >= 0 && column < this.cols) {
        const cell = this.cells[y]![column]!;
        cell.ch = ch;
        cell.style = { ...cell.style, ...style };
      }
      column += 1;
    }
    return column;
  }

  segments(x: number, y: number, parts: Segment[], limit = this.cols - x): number {
    let column = x;
    const end = x + limit;
    for (const part of parts) {
      if (column >= end) {
        break;
      }
      const room = end - column;
      const list = chars(part.text);
      // A part whose first word cannot fit is left out, so a line never ends on a word cut to a letter or two.
      if (
        list.length > room &&
        chars(part.text.trimStart().split(' ')[0] ?? '').length +
          (list.length - chars(part.text.trimStart()).length) >
          room - 1
      ) {
        break;
      }
      const style: Style = {};
      if (part.fg !== undefined) {
        style.fg = part.fg;
      }
      if (part.bg !== undefined) {
        style.bg = part.bg;
      }
      if (part.bold !== undefined) {
        style.bold = part.bold;
      }
      column = this.put(column, y, clip(part.text, room), style);
    }
    return column;
  }

  /**
   * The topmost clickable part under a cell, if any.
   */
  targetAt(x: number, y: number): HitTarget | undefined {
    for (let index = this.targets.length - 1; index >= 0; index -= 1) {
      const target = this.targets[index]!;
      if (x >= target.x && x < target.x + target.w && y >= target.y && y < target.y + target.h) {
        return target;
      }
    }
    return undefined;
  }

  /**
   * The grid as ANSI text, one line per row, each cut at `limit` columns so nothing is written past a narrower terminal.
   */
  toAnsi(limit = this.cols): string {
    const rgb = (hex: string): string => {
      const value = Number.parseInt(hex.slice(1), 16);
      return `${(value >> 16) & 255};${(value >> 8) & 255};${value & 255}`;
    };
    const cut = (line: Segment[]): Segment[] => {
      let room = limit;
      const out: Segment[] = [];
      for (const segment of line) {
        if (room <= 0) {
          break;
        }
        const list = chars(segment.text);
        out.push(
          list.length <= room ? segment : { ...segment, text: list.slice(0, room).join('') },
        );
        room -= list.length;
      }
      return out;
    };
    return this.toLines()
      .map(line =>
        cut(line)
          .map(segment => {
            const codes: string[] = [];
            if (segment.bold === true) {
              codes.push('1');
            }
            if (segment.strike === true) {
              codes.push('9');
            }
            if (segment.fg !== undefined) {
              codes.push(`38;2;${rgb(segment.fg)}`);
            }
            if (segment.bg !== undefined) {
              codes.push(`48;2;${rgb(segment.bg)}`);
            }
            return codes.length === 0
              ? segment.text
              : `\x1b[${codes.join(';')}m${segment.text}\x1b[0m`;
          })
          .join(''),
      )
      .join('\n');
  }

  toLines(): Segment[][] {
    return this.cells.map(row => {
      const out: Segment[] = [];
      for (const cell of row) {
        // Every cell leaves through the terminal palette, so no screen can draw a fill or a color outside it.
        const style = { ...cell.style, ...terminalColors(cell.style.fg, cell.style.bg) };
        const last = out[out.length - 1];
        if (last !== undefined && sameStyle(last, style)) {
          last.text += cell.ch;
        } else {
          out.push({
            bg: style.bg,
            bold: style.bold,
            fg: style.fg,
            strike: style.strike,
            text: cell.ch,
          });
        }
      }
      return out;
    });
  }

  toPlain(): string {
    return this.cells.map(row => row.map(cell => cell.ch).join('')).join('\n');
  }

  vline(x: number, y: number, h: number, style: Style, top = '│', bottom = '│'): void {
    for (let row = 0; row < h; row += 1) {
      this.put(x, y + row, row === 0 ? top : row === h - 1 ? bottom : '│', style);
    }
  }
}
