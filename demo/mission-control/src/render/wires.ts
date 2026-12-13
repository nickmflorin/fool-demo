import type { Grid, Style } from './grid.ts';

const Up = 1;
const Down = 2;
const Left = 4;
const Right = 8;

/**
 * Defines the line character for each set of directions a cell's wires leave it in.
 */
const Glyphs: Readonly<Record<number, string>> = {
  [Down]: '│',
  [Down | Left]: '┐',
  [Down | Left | Right]: '┬',
  [Down | Right]: '┌',
  [Left]: '─',
  [Left | Right]: '─',
  [Right]: '─',
  [Up]: '│',
  [Up | Down]: '│',
  [Up | Down | Left]: '┤',
  [Up | Down | Left | Right]: '┼',
  [Up | Down | Right]: '├',
  [Up | Left]: '┘',
  [Up | Left | Right]: '┴',
  [Up | Right]: '└',
};

/**
 * Draws connectors that meet cleanly: every wire is added first, and each cell then takes the
 * character that joins all the wires through it.
 */
export class Wires {
  readonly #arms = new Map<string, { arms: number; style: Style; x: number; y: number }>();
  readonly #heads: { style: Style; text: string; x: number; y: number }[] = [];

  /**
   * Runs a wire leftwards to a column, ending in an arrowhead.
   */
  back(from: { x: number; y: number }, to: number, style: Style): void {
    this.#run(from.x, from.y, to, from.y, style);
    this.#heads.push({ style, text: '◀', x: to, y: from.y });
  }

  /**
   * Runs a wire down a column, ending in an arrowhead.
   */
  down(x: number, y: number, to: number, style: Style): void {
    this.#run(x, y, x, to, style);
    this.#heads.push({ style, text: '▼', x, y: to });
  }

  draw(grid: Grid): void {
    for (const { arms, style, x, y } of this.#arms.values()) {
      grid.put(x, y, Glyphs[arms] ?? ' ', style);
    }
    for (const { style, text, x, y } of this.#heads) {
      grid.put(x, y, text, style);
    }
  }

  /**
   * Joins a point to another on its right through a vertical trunk at `trunk`, ending in an
   * arrowhead where `head` asks for one.
   */
  join(
    from: { x: number; y: number },
    to: { x: number; y: number },
    trunk: number,
    style: Style,
    head = true,
  ): void {
    this.#run(from.x, from.y, trunk, from.y, style);
    this.#run(trunk, from.y, trunk, to.y, style);
    this.#run(trunk, to.y, to.x, to.y, style);
    if (head) {
      this.#heads.push({ style, text: '▶', ...to });
    }
  }

  /**
   * Runs a wire through corners in order, ending in the arrowhead given, if any.
   */
  path(
    points: readonly { x: number; y: number }[],
    style: Style,
    head: '▲' | '▶' | '▼' | null = null,
  ): void {
    points.slice(1).forEach((to, index) => {
      const from = points.at(index) ?? to;
      this.#run(from.x, from.y, to.x, to.y, style);
    });
    const end = points.at(-1);
    if (head !== null && end !== undefined) {
      this.#heads.push({ style, text: head, ...end });
    }
  }

  #arm(x: number, y: number, arms: number, style: Style): void {
    const key = `${x},${y}`;
    this.#arms.set(key, { arms: (this.#arms.get(key)?.arms ?? 0) | arms, style, x, y });
  }

  #run(x0: number, y0: number, x1: number, y1: number, style: Style): void {
    if (y0 === y1) {
      const [from, to] = x0 < x1 ? [x0, x1] : [x1, x0];
      for (let x = from; x < to; x += 1) {
        this.#arm(x, y0, Right, style);
        this.#arm(x + 1, y0, Left, style);
      }
      return;
    }
    const [from, to] = y0 < y1 ? [y0, y1] : [y1, y0];
    for (let y = from; y < to; y += 1) {
      this.#arm(x0, y, Down, style);
      this.#arm(x0, y + 1, Up, style);
    }
  }
}
