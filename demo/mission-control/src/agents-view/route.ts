import type { Point } from './layout.ts';
import type { Rect } from '../render/effects.ts';

const Steps = [
  { dx: 1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: -1 },
] as const;

const BendCost = 4;
/**
 * Defines what it costs to cross another connector, which a route does only to save a long way
 * round.
 */
const CrossCost = 3;
const FollowCost = 60;

/**
 * Finds the shortest way with the fewest corners between two cells that enters no box, or null
 * where there is none. `taken` are the cells other connectors run through.
 */
export const routeBetween = (
  from: Point,
  to: Point,
  area: Rect,
  boxes: readonly Rect[],
  taken: ReadonlySet<string>,
): null | Point[] => {
  const blocked = new Uint8Array(area.w * area.h);
  for (const box of boxes) {
    for (let y = Math.max(box.y, area.y); y < Math.min(box.y + box.h, area.y + area.h); y += 1) {
      for (let x = Math.max(box.x, area.x); x < Math.min(box.x + box.w, area.x + area.w); x += 1) {
        blocked[(y - area.y) * area.w + (x - area.x)] = 1;
      }
    }
  }
  const index = ({ x, y }: Point): number => (y - area.y) * area.w + (x - area.x);

  const isInside = ({ x, y }: Point): boolean =>
    x >= area.x && x < area.x + area.w && y >= area.y && y < area.y + area.h;

  if (!isInside(from) || !isInside(to)) {
    return null;
  }
  blocked[index(from)] = 0;
  blocked[index(to)] = 0;
  const size = area.w * area.h;
  const costs = new Float64Array(size * 4).fill(Number.POSITIVE_INFINITY);
  const before = new Int32Array(size * 4).fill(-1);
  /* Costs are small whole numbers, so states wait in one bucket per cost. */
  const buckets: number[][] = [[]];
  Steps.forEach((_step, turn) => {
    costs[index(from) * 4 + turn] = 0;
    buckets[0]?.push(index(from) * 4 + turn);
  });
  for (let cost = 0; cost < buckets.length; cost += 1) {
    for (const state of buckets[cost] ?? []) {
      if (costs[state] !== cost) {
        continue;
      }
      const cell = Math.floor(state / 4);
      const turn = state % 4;
      const at = { x: area.x + (cell % area.w), y: area.y + Math.floor(cell / area.w) };
      if (cell === index(to)) {
        const path: Point[] = [];
        for (let back = state; back >= 0; back = before[back] ?? -1) {
          const here = Math.floor(back / 4);
          path.unshift({ x: area.x + (here % area.w), y: area.y + Math.floor(here / area.w) });
        }
        return corners(path);
      }
      Steps.forEach(({ dx, dy }, next) => {
        const point = { x: at.x + dx, y: at.y + dy };
        if (!isInside(point) || blocked[index(point)] === 1 || (next + 2) % 4 === turn) {
          return;
        }
        const isTaken = taken.has(`${point.x},${point.y}`);
        const total =
          cost +
          1 +
          (next === turn ? 0 : BendCost) +
          (isTaken ? (taken.has(`${at.x},${at.y}`) ? FollowCost : CrossCost) : 0);
        const key = index(point) * 4 + next;
        if (total < (costs[key] ?? 0)) {
          costs[key] = total;
          before[key] = state;
          while (buckets.length <= total) {
            buckets.push([]);
          }
          buckets[total]?.push(key);
        }
      });
    }
  }
  return null;
};

/**
 * Drops every cell of a path that lies on the line between the two beside it.
 */
const corners = (path: readonly Point[]): Point[] =>
  path.filter((point, index) => {
    const last = path.at(index - 1);
    const next = path.at(index + 1);
    return (
      index === 0 ||
      last === undefined ||
      next === undefined ||
      !((last.x === point.x && point.x === next.x) || (last.y === point.y && point.y === next.y))
    );
  });

/**
 * Lists every cell a path of corners runs through, as `x,y`.
 */
export const cellsOn = (points: readonly Point[]): string[] =>
  points.slice(1).flatMap((to, index) => {
    const from = points.at(index) ?? to;
    const length = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y));
    return Array.from({ length: length + 1 }, (_cell, step) => {
      const along = length === 0 ? 0 : step / length;
      return `${Math.round(from.x + (to.x - from.x) * along)},${Math.round(
        from.y + (to.y - from.y) * along,
      )}`;
    });
  });

/**
 * Tells whether a path runs along another connector, rather than across one.
 */
export const isAlongside = (points: readonly Point[], taken: ReadonlySet<string>): boolean =>
  [...new Set(cellsOn(points))].some(
    (cell, index, cells) => index > 0 && taken.has(cell) && taken.has(cells[index - 1] ?? ''),
  );

/**
 * Lists the cells words of this length take from a point on, as `x,y`.
 */
export const cellsAlong = ({ x, y }: Point, length: number): string[] =>
  Array.from({ length }, (_letter, index) => `${x + index},${y}`);

/**
 * Finds where a line's words go: on its longest level stretch that no other line crosses, or beside
 * an upright one where no level one is long enough. The boxes are drawn after the lines, so no
 * words go in a box's place.
 */
export const labelSpot = (
  path: readonly Point[],
  length: number,
  {
    boxes,
    isBlank,
    taken,
  }: {
    boxes: readonly Rect[];
    isBlank: (point: Point) => boolean;
    taken: ReadonlySet<string>;
  },
): Point | undefined => {
  const stretches = path.slice(1).map((to, index) => ({ from: path.at(index) ?? to, to }));
  const onLevel = stretches
    .filter(({ from, to }) => from.y === to.y)
    .sort((a, b) => Math.abs(b.from.x - b.to.x) - Math.abs(a.from.x - a.to.x))
    .flatMap(({ from, to }) => {
      const x = Math.min(from.x, to.x) + 1;
      const spare = Math.abs(from.x - to.x) - length - 1;
      return Array.from({ length: Math.max(0, spare) }, (_start, index) => ({
        x: x + index,
        y: from.y,
      })).sort((a, b) => Math.abs(a.x - x - spare / 2) - Math.abs(b.x - x - spare / 2));
    })
    .find(at => cellsAlong(at, length).every(cell => !taken.has(cell)));
  const besideUpright = stretches
    .filter(({ from, to }) => from.x === to.x)
    .flatMap(({ from, to }) =>
      Array.from({ length: Math.abs(from.y - to.y) }, (_row, index) => ({
        x: from.x + 1,
        y: Math.min(from.y, to.y) + index,
      })),
    )
    .find(
      ({ x, y }) =>
        Array.from({ length }, (_letter, index) => ({ x: x + index, y })).every(isBlank) &&
        boxes.every(
          box => y < box.y || y >= box.y + box.h || x >= box.x + box.w || x + length <= box.x,
        ),
    );
  return onLevel ?? besideUpright;
};
