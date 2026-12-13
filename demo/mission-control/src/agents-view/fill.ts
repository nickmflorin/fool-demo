import type { Chart, PlacedBox, Point, Wire } from './layout.ts';
import type { Rect } from '../render/effects.ts';

import { cellsOn } from './route.ts';

/**
 * Describes a small box for finished work: the node it stands for, with any others told by it.
 */
export interface Chip {
  also: readonly string[];
  id: string;
  w: number;
}

/**
 * Describes the finished work a box started, as chips in the order they ran. Each option says less
 * than the one before it, in less room.
 */
export interface Trail {
  from: string;
  options: readonly (readonly Chip[])[];
}

/**
 * Defines the widest a box grows where it has a row to itself.
 */
const WidestBox = 64;

const ChipRows = 3;

/**
 * Defines the columns an arrow between two chips takes.
 */
const ArrowColumns = 3;

/**
 * Defines the width of the chip that counts the finished work there was no room for.
 */
const EarlierWidth = 16;

/**
 * Keeps track of which cells of a half are free.
 */
class Room {
  readonly #area: Rect;
  readonly #taken = new Set<string>();

  constructor(area: Rect, { boxes, wires }: Chart) {
    this.#area = area;
    for (const box of boxes) {
      this.takeBox(box);
    }
    for (const wire of wires) {
      this.takeWire(wire);
    }
  }

  columnsFrom(x: number, y: number, h: number): number {
    let w = 0;
    while (this.isFree({ h, w: 1, x: x + w, y })) {
      w += 1;
    }
    return w;
  }

  isFree({ h, w, x, y }: Rect): boolean {
    return (
      x >= this.#area.x &&
      y >= this.#area.y &&
      x + w <= this.#area.x + this.#area.w &&
      y + h <= this.#area.y + this.#area.h &&
      Array.from({ length: h }, (_row, row) => row).every(row =>
        Array.from({ length: w }, (_column, column) => column).every(
          column => !this.#taken.has(`${x + column},${y + row}`),
        ),
      )
    );
  }

  isLastRow(y: number): boolean {
    return y === this.#area.y + this.#area.h - 1;
  }

  takeBox({ h, w, x, y }: Rect): void {
    for (let row = y; row < y + h; row += 1) {
      for (let column = x; column < x + w; column += 1) {
        this.#taken.add(`${column},${row}`);
      }
    }
  }

  takeWire({ points }: Wire): void {
    for (const cell of cellsOn(points)) {
      this.#taken.add(cell);
    }
  }
}

/**
 * Grows a box right, where it has its row to itself, and then down, as far as it has words for.
 */
const grown = (
  box: PlacedBox,
  boxes: readonly PlacedBox[],
  room: Room,
  linesIn: (w: number) => number,
): PlacedBox => {
  const isAlone = !boxes.some(
    other => other.id !== box.id && other.y === box.y && other.w === box.w,
  );
  // A column stays free beside it, so it never touches what is next to it.
  const right = room.columnsFrom(box.x + box.w, box.y, box.h) - 1;
  const w = isAlone ? Math.max(box.w, Math.min(WidestBox, box.w + Math.max(0, right))) : box.w;
  const most = linesIn(w) + 2;
  let h = box.h;
  while (
    h < most &&
    room.isFree({ h: 1, w, x: box.x, y: box.y + h }) &&
    (room.isLastRow(box.y + h) || room.isFree({ h: 1, w, x: box.x, y: box.y + h + 1 }))
  ) {
    h += 1;
  }
  return { ...box, h, w };
};

const widthOf = (chips: readonly Chip[]): number =>
  chips.reduce((sum, { w }) => sum + w + ArrowColumns, 0);

/**
 * Shortens a trail to the room there is: the newest chips stay, and one chip counts the rest.
 */
const shortened = (chips: readonly Chip[], columns: number): readonly Chip[] => {
  const from = chips.findIndex(
    (_chip, index) =>
      index > 0 && widthOf(chips.slice(index)) + EarlierWidth + ArrowColumns <= columns,
  );
  const counted = chips.slice(0, Math.max(0, from)).flatMap(({ also, id }) => [id, ...also]);
  const first = counted.at(0);
  return from === -1 || first === undefined
    ? []
    : [{ also: counted.slice(1), id: first, w: EarlierWidth }, ...chips.slice(from)];
};

/**
 * Places a trail's chips along one row, each led to by the one before.
 */
const placed = (
  chips: readonly Chip[],
  start: readonly Point[],
  x: number,
  y: number,
): { boxes: PlacedBox[]; wires: Wire[] } =>
  chips.reduce<{ boxes: PlacedBox[]; wires: Wire[] }>(
    (row, { also, id, w }) => {
      const before = row.boxes.at(-1);
      const at = before === undefined ? x : before.x + before.w + ArrowColumns - 1;
      row.wires.push({
        head: '▶',
        points: [
          ...(before === undefined ? start : [{ x: before.x + before.w - 1, y: y + 1 }]),
          { x: at - 1, y: y + 1 },
        ],
        to: id,
      });
      row.boxes.push({ also, h: ChipRows, id, w, x: at, y });
      return row;
    },
    { boxes: [], wires: [] },
  );

/**
 * Uses the room a chart leaves free, without moving anything in it: boxes at work grow to say more,
 * and finished work is strung out as small boxes beside or under what started it.
 *
 * `linesIn` says how many lines a box has to say at a width, or null for one that keeps its size.
 */
export const fillChart = (
  chart: Chart,
  area: Rect,
  linesIn: (id: string, w: number) => null | number,
  trails: readonly Trail[],
): Chart => {
  const room = new Room(area, chart);
  const boxes = chart.boxes.map(box => {
    if (linesIn(box.id, box.w) === null) {
      return box;
    }
    const lines = linesIn(box.id, box.w) ?? 0;
    if (lines === 0) {
      return box;
    }
    const next = grown(box, chart.boxes, room, w => linesIn(box.id, w) ?? 0);
    room.takeBox(next);
    return next;
  });
  return trails.reduce<Chart>(
    (filled, { from, options }) => {
      const box = filled.boxes.find(({ id }) => id === from);
      if (box === undefined) {
        return filled;
      }
      const spots = [
        {
          start: [{ x: box.x + box.w - 1, y: box.y + 1 }],
          x: box.x + box.w + ArrowColumns - 1,
          y: box.y,
        },
        {
          start: [
            { x: box.x + 2, y: box.y + box.h - 1 },
            { x: box.x + 2, y: box.y + box.h + 1 },
          ],
          x: box.x + 2 + ArrowColumns,
          y: box.y + box.h,
        },
      ].map(({ start, x, y }) => ({
        columns: room.columnsFrom(x - ArrowColumns + 1, y, ChipRows),
        start,
        x,
        y,
      }));
      const widest = [...spots].sort((a, b) => b.columns - a.columns).at(0);
      const whole = options
        .flatMap(chips =>
          spots.filter(({ columns }) => widthOf(chips) <= columns).map(spot => ({ chips, spot })),
        )
        .at(0);
      const { chips, spot } = whole ?? {
        chips: shortened(options.at(-1) ?? [], widest?.columns ?? 0),
        spot: widest,
      };
      if (spot === undefined || chips.length === 0) {
        return filled;
      }
      const row = placed(chips, spot.start, spot.x, spot.y);
      row.boxes.forEach(chip => {
        room.takeBox(chip);
      });
      row.wires.forEach(wire => {
        room.takeWire(wire);
      });
      return {
        ...filled,
        boxes: [...filled.boxes, ...row.boxes],
        wires: [...filled.wires, ...row.wires],
      };
    },
    { ...chart, boxes },
  );
};
