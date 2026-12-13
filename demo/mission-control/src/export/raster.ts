import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Rect } from '../render/effects.ts';
import type { Grid } from '../render/grid.ts';

import { Terminal } from '../render/theme.ts';

const GlyphSource = fileURLToPath(new URL('../../scripts/export/glyphs.swift', import.meta.url));

/**
 * The CoreText glyph program, compiled once per version of its source into the temp folder.
 */
const glyphProgram = (): string => {
  const source = readFileSync(GlyphSource);
  const digest = createHash('sha1').update(source).digest('hex').slice(0, 12);
  const dir = join(tmpdir(), 'mission-control-export');
  const binary = join(dir, `glyphs-${digest}`);
  if (!existsSync(binary)) {
    mkdirSync(dir, { recursive: true });
    // cspell:disable-next-line
    execFileSync('swiftc', ['-O', GlyphSource, '-o', binary], {
      stdio: ['ignore', 'ignore', 'inherit'],
    });
  }
  return binary;
};

/**
 * Asks the glyph program for coverage masks: one per cell glyph, or one block of centered text.
 */
export const rasterize = (request: object, bytes: number): Buffer => {
  const out = execFileSync(glyphProgram(), { input: JSON.stringify(request), maxBuffer: 1 << 30 });
  if (out.length !== bytes) {
    throw new Error(`the glyph program returned ${out.length} bytes, expected ${bytes}`);
  }
  return out;
};

const rgbOf = (hex: string | undefined, fallback: string): [number, number, number] => {
  const value = Number.parseInt((hex ?? fallback).slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

/**
 * Defines the parts of a cell a box-drawing character lights: which of its four arms, and whether
 * heavy or dashed.
 */
type Arms = {
  dash?: boolean;
  down?: boolean;
  heavy?: boolean;
  left?: boolean;
  right?: boolean;
  up?: boolean;
};

const BoxArms: Partial<Record<string, Arms>> = {
  '─': { left: true, right: true },
  '━': { heavy: true, left: true, right: true },
  '│': { down: true, up: true },
  '┃': { down: true, heavy: true, up: true },
  '┆': { dash: true, down: true, up: true },
  '┌': { down: true, right: true },
  '┏': { down: true, heavy: true, right: true },
  '┐': { down: true, left: true },
  '┓': { down: true, heavy: true, left: true },
  '└': { right: true, up: true },
  '┗': { heavy: true, right: true, up: true },
  '┘': { left: true, up: true },
  '┛': { heavy: true, left: true, up: true },
  '├': { down: true, right: true, up: true },
  '┣': { down: true, heavy: true, right: true, up: true },
  '┤': { down: true, left: true, up: true },
  '┬': { down: true, left: true, right: true },
  '┳': { down: true, heavy: true, left: true, right: true },
  '┴': { left: true, right: true, up: true },
  '┻': { heavy: true, left: true, right: true, up: true },
  '┼': { down: true, left: true, right: true, up: true },
  '╭': { down: true, right: true },
  '╮': { down: true, left: true },
  '╯': { left: true, up: true },
  '╰': { right: true, up: true },
};

/**
 * Draws a terminal grid into RGB frames of a fixed size, centered on black, cell by cell.
 */
export class Rasterizer {
  readonly cellH: number;
  readonly cellW: number;
  readonly height: number;
  readonly width: number;
  readonly #masks = new Map<string, Buffer>();
  readonly #x: number;
  readonly #y: number;

  constructor(cols: number, rows: number, width: number, height: number) {
    this.width = width;
    this.height = height;
    // Cells keep a terminal's shape, about 1:2 and at widest 5:9, as large as the frame allows.
    this.cellW = Math.min(Math.floor(width / cols), Math.floor((height / rows) * (5 / 9)));
    this.cellH = Math.min(Math.floor(height / rows), this.cellW * 2 + 1);
    this.#x = Math.floor((width - cols * this.cellW) / 2);
    this.#y = Math.floor((height - rows * this.cellH) / 2);
  }

  /**
   * One frame of the grid, as packed RGB rows.
   */
  frame(grid: Grid): Buffer {
    this.prepare([grid]);
    const pixels = Buffer.alloc(this.width * this.height * 3);
    const { cellH, cellW } = this;
    grid.toLines().forEach((line, row) => {
      let col = 0;
      for (const segment of line) {
        const fg = rgbOf(segment.fg, Terminal.text);
        const bg = rgbOf(segment.bg, Terminal.background);
        for (const ch of Array.from(segment.text)) {
          const x0 = this.#x + col * cellW;
          const y0 = this.#y + row * cellH;
          for (let y = 0; y < cellH; y += 1) {
            for (let x = 0; x < cellW; x += 1) {
              const at = ((y0 + y) * this.width + x0 + x) * 3;
              pixels[at] = bg[0];
              pixels[at + 1] = bg[1];
              pixels[at + 2] = bg[2];
            }
          }
          const coverage = this.#coverage(ch, segment.bold === true);
          if (coverage !== null) {
            for (let i = 0; i < coverage.length; i += 1) {
              const alpha = (coverage[i] ?? 0) / 255;
              if (alpha > 0) {
                const at = ((y0 + Math.floor(i / cellW)) * this.width + x0 + (i % cellW)) * 3;
                pixels[at] = Math.round(bg[0] + (fg[0] - bg[0]) * alpha);
                pixels[at + 1] = Math.round(bg[1] + (fg[1] - bg[1]) * alpha);
                pixels[at + 2] = Math.round(bg[2] + (fg[2] - bg[2]) * alpha);
              }
            }
          }
          if (segment.strike === true) {
            const y = y0 + Math.floor(cellH / 2);
            for (let x = 0; x < cellW; x += 1) {
              const at = (y * this.width + x0 + x) * 3;
              pixels[at] = fg[0];
              pixels[at + 1] = fg[1];
              pixels[at + 2] = fg[2];
            }
          }
          col += 1;
        }
      }
    });
    return pixels;
  }

  /**
   * Renders, in one call to the glyph program, every glyph of the grids not yet rendered.
   */
  prepare(grids: readonly Grid[]): void {
    const wanted = new Map<string, { bold: boolean; ch: string }>();
    for (const grid of grids) {
      for (const row of grid.cells) {
        for (const cell of row) {
          const key = `${cell.style.bold === true ? 'b' : 'r'}${cell.ch}`;
          if (cell.ch !== ' ' && BoxArms[cell.ch] === undefined && !this.#masks.has(key)) {
            wanted.set(key, { bold: cell.style.bold === true, ch: cell.ch });
          }
        }
      }
    }
    if (wanted.size === 0) {
      return;
    }
    const size = this.cellW * this.cellH;
    const glyphs = [...wanted.values()];
    const out = rasterize(
      { cellH: this.cellH, cellW: this.cellW, font: 'Menlo', glyphs, mode: 'cells' },
      size * glyphs.length,
    );
    [...wanted.keys()].forEach((key, index) => {
      this.#masks.set(key, out.subarray(index * size, (index + 1) * size));
    });
  }

  /**
   * Darkens a frame outside `lit`, parts of the grid: by half where `strength` is 1.
   */
  spotlight(pixels: Buffer, lit: readonly Rect[], strength: number): void {
    const spans = lit.map(({ h, w, x, y }) => ({
      bottom: this.#y + (y + h) * this.cellH,
      left: this.#x + x * this.cellW,
      right: this.#x + (x + w) * this.cellW,
      top: this.#y + y * this.cellH,
    }));
    for (let y = 0; y < this.height; y += 1) {
      const across = spans.filter(({ bottom, top }) => y >= top && y < bottom);
      for (let x = 0; x < this.width; x += 1) {
        if (!across.some(({ left, right }) => x >= left && x < right)) {
          const at = (y * this.width + x) * 3;
          for (let channel = at; channel < at + 3; channel += 1) {
            pixels[channel] = Math.round((pixels[channel] ?? 0) * (1 - strength / 2));
          }
        }
      }
    }
  }

  /**
   * Returns a cell's coverage mask: drawn by rule for a box line, so neighbors join with no gap,
   * and from the font otherwise.
   */
  #coverage(ch: string, bold: boolean): Buffer | null {
    if (ch === ' ') {
      return null;
    }
    const arms = BoxArms[ch];
    if (arms === undefined) {
      return this.#masks.get(`${bold ? 'b' : 'r'}${ch}`) ?? null;
    }
    const key = `box${ch}`;
    const known = this.#masks.get(key);
    if (known !== undefined) {
      return known;
    }
    const { cellH, cellW } = this;
    const mask = Buffer.alloc(cellW * cellH);
    const thick = Math.max(1, Math.round(cellW / (arms.heavy === true ? 4 : 8)));
    const cx = Math.floor((cellW - thick) / 2);
    const cy = Math.floor((cellH - thick) / 2);

    const fill = (x0: number, y0: number, x1: number, y1: number): void => {
      for (let y = y0; y < y1; y += 1) {
        if (arms.dash === true && Math.floor(y / Math.max(2, Math.floor(cellH / 6))) % 2 === 1) {
          continue;
        }
        for (let x = x0; x < x1; x += 1) {
          mask[y * cellW + x] = 255;
        }
      }
    };

    if (arms.left === true) {
      fill(0, cy, cx + thick, cy + thick);
    }
    if (arms.right === true) {
      fill(cx, cy, cellW, cy + thick);
    }
    if (arms.up === true) {
      fill(cx, 0, cx + thick, cy + thick);
    }
    if (arms.down === true) {
      fill(cx, cy, cx + thick, cellH);
    }
    this.#masks.set(key, mask);
    return mask;
  }
}
