import cfonts from 'cfonts';

import type { Grid } from './grid.ts';

import { width } from './grid.ts';
import { BannerStops, gradientAt } from './theme.ts';

export interface Rect {
  h: number;
  w: number;
  x: number;
  y: number;
}

export const seeded = (seed: number): (() => number) => {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let mixed = value;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
};

const ConfettiGlyphs = ['✦', '*', '•', '+', '◆', '°', '✧', '▪'];

export const ConfettiSeconds = 1.5;

export const drawConfetti = (
  grid: Grid,
  area: Rect,
  originX: number,
  originY: number,
  seed: number,
  elapsed: number,
  count = 46,
): void => {
  if (elapsed < 0 || elapsed > ConfettiSeconds) {
    return;
  }
  const random = seeded(seed);
  for (let index = 0; index < count; index += 1) {
    const vx = (random() - 0.5) * 120;
    const vy = -(random() * 16 + 6);
    const delay = random() * 0.25;
    const glyph = ConfettiGlyphs[Math.floor(random() * ConfettiGlyphs.length)]!;
    const hue = random();
    const age = elapsed - delay;
    if (age < 0) {
      continue;
    }
    const x = Math.round(originX + vx * age);
    const y = Math.round(originY + vy * age + 22 * age * age);
    if (x < area.x || x >= area.x + area.w || y < area.y || y >= area.y + area.h) {
      continue;
    }
    grid.put(x, y, glyph, { bold: true, fg: gradientAt(BannerStops, hue) });
  }
};

const glyphCache = new Map<string, string[]>();

/**
 * One character in a cfonts face, as rows padded to one width.
 */
const bigGlyph = (ch: string, font: 'block' | 'chrome' | 'tiny'): string[] => {
  const key = `${font}:${ch}`;
  const cached = glyphCache.get(key);
  if (cached !== undefined) {
    return cached;
  }
  const result = cfonts.render(ch, { colors: ['system'], font, maxLength: 0, space: false }) as
    | false
    | { array: string[] };
  const lines =
    result === false
      ? [ch]
      : result.array
          .join('\n')
          .split('\n')
          .map(line => line.replace(/\x1b\[[0-9;]*m/g, '').replace(/\s+$/, ''));
  while (lines.length > 1 && lines[lines.length - 1]!.trim() === '') {
    lines.pop();
  }
  while (lines.length > 1 && lines[0]!.trim() === '') {
    lines.shift();
  }
  const indent = Math.min(
    ...lines.filter(line => line.trim() !== '').map(line => line.length - line.trimStart().length),
    99,
  );
  const trimmed = lines.map(line => line.slice(Math.min(indent, line.length)));
  const size = Math.max(...trimmed.map(width));
  const glyph = trimmed.map(line => line + ' '.repeat(size - width(line)));
  glyphCache.set(key, glyph);
  return glyph;
};

const bigCache = new Map<string, string[]>();

/**
 * Text in a cfonts face, set one character at a time. cfonts wraps a whole string to the terminal it finds, which is
 * 80 columns wherever output is not a terminal, so a line set whole would break differently in a snapshot.
 */
export const bigText = (text: string, font: 'block' | 'chrome' | 'tiny'): string[] => {
  const key = `${font}:${text}`;
  const cached = bigCache.get(key);
  if (cached !== undefined) {
    return cached;
  }
  const glyphs = Array.from(text).map(ch => (ch === ' ' ? null : bigGlyph(ch, font)));
  const rows = Math.max(1, ...glyphs.map(glyph => glyph?.length ?? 0));
  const gap = font === 'block' ? 1 : 1;
  const lines = Array.from({ length: rows }, (_unused, row) =>
    glyphs
      .map(glyph =>
        glyph === null
          ? ' '.repeat(font === 'block' ? 4 : 2)
          : (glyph[row] ?? ' '.repeat(width(glyph[0]!))),
      )
      .join(' '.repeat(gap))
      .replace(/\s+$/, ''),
  );
  bigCache.set(key, lines);
  return lines;
};

export const bigWidth = (lines: string[]): number => Math.max(0, ...lines.map(width));

/**
 * The banner every screen opens on.
 */
export const BannerText = 'MOTLEY FOOL DEMO';

/**
 * Flat letters of single-weight strokes, three rows tall: no shading, no depth.
 */
const FlatGlyphs: Record<string, string[]> = {
  D: ['┬─┐', '│ │', '┴─┘'],
  E: ['┌──', '├─ ', '└──'],
  F: ['┌──', '├─ ', '┴  '],
  L: ['┬  ', '│  ', '└──'],
  M: ['┌┬┐', '│││', '┴ ┴'],
  O: ['┌─┐', '│ │', '└─┘'],
  T: ['─┬─', ' │ ', ' ┴ '],
  Y: ['┬ ┬', '└┬┘', ' ┴ '],
};

const FlatBanner: string[] = [0, 1, 2].map(row =>
  BannerText.split(' ')
    .map(word =>
      Array.from(word)
        .map(ch => FlatGlyphs[ch]![row])
        .join(' '),
    )
    .join('   '),
);

/**
 * The banner, flat, in one footprint at every size.
 */
export const bannerLines = (_cols: number): string[] => FlatBanner;

/**
 * Big text in the terminal's own foreground color: no color escape, so it reads on a dark or a light theme.
 */
export const drawSolidLines = (grid: Grid, lines: string[], x: number, y: number): void => {
  lines.forEach((line, row) => {
    Array.from(line).forEach((ch, column) => {
      if (ch !== ' ') {
        grid.put(x + column, y + row, ch, {});
      }
    });
  });
};

export const drawGradientLines = (
  grid: Grid,
  lines: string[],
  x: number,
  y: number,
  phase: number,
  span = bigWidth(lines),
): void => {
  lines.forEach((line, row) => {
    Array.from(line).forEach((ch, column) => {
      if (ch === ' ') {
        return;
      }
      grid.put(x + column, y + row, ch, {
        bold: true,
        fg: gradientAt(BannerStops, column / Math.max(1, span * 1.6) + row * 0.015 + phase),
      });
    });
  });
};
