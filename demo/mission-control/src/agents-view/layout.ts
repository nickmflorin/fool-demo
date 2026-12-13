import type { Rect } from '../render/effects.ts';

/**
 * Describes one node of the chart before it is placed: the least width its name needs, the lines
 * it has to say, and what it forked. Each stage of forks is drawn as a row under the one before.
 */
export interface Item {
  id: string;
  /**
   * Whether its work is over, so it gives up its room first.
   */
  isClosed: boolean;
  /**
   * Whether it is over though what it ran beside is not, so it keeps its place while there is room.
   */
  isDone: boolean;
  /**
   * Whether its forks keep their boxes once they are over, as a review's readers do while it runs.
   */
  keepsForks: boolean;
  /**
   * The narrowest box that still holds its name.
   */
  least: number;
  /**
   * How many lines it has to say, the most needed first.
   */
  lines: number;
  stages: readonly (readonly Item[])[];
  /**
   * The instant it was last heard of: its last one once it is over, or the one it started at.
   */
  touched: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface PlacedBox extends Rect {
  /**
   * The other nodes the box stands for, where it tells several as one.
   */
  also?: readonly string[];
  id: string;
}

/**
 * Describes one connector: its corners in order, the box it leads to, and the arrow it ends in.
 */
export interface Wire {
  head: '▶' | '▼' | null;
  points: readonly Point[];
  to: string;
}

export interface Chart {
  boxes: readonly PlacedBox[];
  /**
   * The finished branches with no room for a box of their own, oldest first.
   */
  folded: readonly string[];
  wires: readonly Wire[];
}

export interface FittedChart extends Chart {
  /**
   * How much the chart leaves unsaid to fit: 0 says everything.
   */
  cost: number;
}

/**
 * Defines the id of the box that stands for the finished branches folded away.
 */
export const FoldedId = 'folded';

/**
 * Defines the columns between a box and the one it leads to on its right.
 */
const ChainGap = 3;

/**
 * Defines the rows a fork takes: the bus its branches leave from, and their arrows.
 */
const ForkRows = 2;

const BoxWidths = [26, 32, 40, 50] as const;

const ChipWidth = 30;

/**
 * Defines how many arrangements of a subtree are kept while the best is looked for.
 */
const MostVariants = 24;

interface Pieces {
  boxes: PlacedBox[];
  folded: string[];
  wires: Wire[];
}

/**
 * Describes one way to draw a subtree: the room it takes, what it leaves unsaid, where its own box
 * is, and where its forks can lead on from.
 */
interface Variant {
  box: Rect;
  cost: number;
  h: number;
  place: (x: number, y: number) => Pieces;
  w: number;
}

/**
 * Describes one way to draw a row of forks: where a connector enters each, and where the row's own
 * connectors leave it.
 */
interface Row {
  cost: number;
  entries: readonly { head: Wire['head']; to: string; x: number }[];
  /**
   * The column each connector leaves from, and how far down the row its box ends.
   */
  exits: readonly { h: number; x: number }[];
  h: number;
  place: (x: number, y: number) => Pieces;
  w: number;
}

interface Bounds {
  h: number;
  w: number;
}

const merge = (...pieces: readonly Pieces[]): Pieces => ({
  boxes: pieces.flatMap(({ boxes }) => boxes),
  folded: pieces.flatMap(({ folded }) => folded),
  wires: pieces.flatMap(({ wires }) => wires),
});

/**
 * Keeps the arrangements that fit and that no other beats on width, height and cost at once.
 */
const worthKeeping = <T extends { cost: number; h: number; w: number }>(
  options: readonly T[],
  { h, w }: Bounds,
): T[] => {
  const kept: T[] = [];
  for (const option of [...options].sort((a, b) => a.cost - b.cost || a.w * a.h - b.w * b.h)) {
    if (
      option.w <= w &&
      option.h <= h &&
      !kept.some(other => other.w <= option.w && other.h <= option.h)
    ) {
      kept.push(option);
    }
  }
  if (kept.length <= MostVariants) {
    return kept;
  }
  // The smallest ones stay whatever they leave out, since they are what a busy moment needs.
  const share = MostVariants / 4;
  return [
    ...new Set([
      ...kept.slice(0, share * 2),
      ...[...kept].sort((a, b) => a.h - b.h || a.w - b.w).slice(0, share),
      ...[...kept].sort((a, b) => a.w - b.w || a.h - b.h).slice(0, share),
    ]),
  ].sort((a, b) => a.cost - b.cost);
};

/**
 * Defines how many of a box's lines say what it is; those after them are its latest steps, which
 * give way first.
 */
const NeededLines = 3;

/**
 * Weighs the lines a box leaves out.
 */
const unsaid = (lines: number, shown: number): number =>
  Math.max(0, Math.min(lines, NeededLines) - shown) * 0.6 +
  Math.max(0, lines - Math.max(shown, NeededLines)) * 0.1;

const middle = (from: number, size: number): number => from + Math.floor(size / 2);

/**
 * Lists the sizes a node's own box can take.
 */
const boxSizes = (
  item: Pick<Item, 'isClosed' | 'least' | 'lines'>,
  most: number,
  isParent = false,
): { cost: number; h: number; w: number }[] => {
  const widths = [...new Set([item.least, ...BoxWidths.filter(width => width > item.least)])];
  const weight = item.isClosed ? 0.3 : 1;
  const least = item.isClosed || isParent ? 1 : 2;
  const rows = Math.max(least, Math.min(item.lines, most));
  return widths.flatMap((w, index) =>
    Array.from({ length: rows - least + 1 }, (_row, extra) => ({
      cost: weight * ((widths.length - 1 - index) * 0.5 + unsaid(item.lines, least + extra)),
      h: least + extra + 2,
      w,
    })),
  );
};

const boxVariant = (
  item: Item,
  { cost, h, w }: { cost: number; h: number; w: number },
): Variant => ({
  box: { h, w, x: 0, y: 0 },
  cost,
  h,
  place: (x, y) => ({ boxes: [{ h, id: item.id, w, x, y }], folded: [], wires: [] }),
  w,
});

/**
 * Stacks boxes down columns, each hung from a trunk on its left.
 */
const comb = (
  columns: readonly (readonly { h: number; id: string }[])[],
  w: number,
  cost: number,
  folded: readonly string[] = [],
): Row => {
  const step = w + 3;
  return {
    cost,
    entries: columns.map((column, index) => ({
      head: null,
      to: column.at(0)?.id ?? '',
      x: index * step,
    })),
    exits: columns.map((column, index) => ({
      h: column.reduce((sum, { h }) => sum + h, 0),
      x: middle(index * step + 2, w),
    })),
    h: Math.max(0, ...columns.map(column => column.reduce((sum, { h }) => sum + h, 0))),
    place: (x, y) => {
      const pieces: Pieces = { boxes: [], folded: [...folded], wires: [] };
      columns.forEach((column, index) => {
        const trunk = x + index * step;
        let top = y;
        for (const { h, id } of column) {
          const row = top + 1;
          pieces.boxes.push({ h, id, w, x: trunk + 2, y: top });
          pieces.wires.push({
            head: '▶',
            points: [
              { x: trunk, y },
              { x: trunk, y: row },
              { x: trunk + 1, y: row },
            ],
            to: id,
          });
          top += h;
        }
      });
      return pieces;
    },
    w: columns.length * step - 1,
  };
};

/**
 * Puts arrangements of several subtrees side by side in one row.
 */
const beside = (parts: readonly Row[]): Row => {
  const starts = parts.map((_part, index) =>
    parts.slice(0, index).reduce((sum, { w }) => sum + w + 1, 0),
  );
  const at = (index: number): number => starts.at(index) ?? 0;
  return {
    cost: parts.reduce((sum, { cost }) => sum + cost, 0),
    entries: parts.flatMap(({ entries }, index) =>
      entries.map(entry => ({ ...entry, x: entry.x + at(index) })),
    ),
    exits: parts.flatMap(({ exits }, index) => exits.map(({ h, x }) => ({ h, x: x + at(index) }))),
    h: Math.max(0, ...parts.map(({ h }) => h)),
    place: (x, y) => merge(...parts.map((part, index) => part.place(x + at(index), y))),
    w: parts.reduce((sum, { w }) => sum + w + 1, -1),
  };
};

const rowOf = (id: string, variant: Variant): Row => ({
  cost: variant.cost,
  entries: [{ head: '▼', to: id, x: middle(variant.box.x, variant.box.w) }],
  exits: [{ h: variant.h, x: middle(variant.box.x, variant.box.w) }],
  h: variant.h,
  place: variant.place,
  w: variant.w,
});

const isLeaf = ({ stages }: Item): boolean => stages.every(stage => stage.length === 0);

/**
 * Puts every way to draw one part of a row beside every way to draw the next.
 */
const inOneRow = (parts: readonly (readonly Row[])[], bounds: Bounds): Row[] =>
  parts.reduce<Row[]>(
    (rows, options, index) =>
      index === 0
        ? [...options]
        : worthKeeping(
            rows.flatMap(row => options.map(option => beside([row, option]))),
            bounds,
          ),
    [],
  );

/**
 * Lists the ways to draw one row of forks: side by side, or where they are many, in a few columns.
 * Those that forked nothing go into columns beside those that did.
 */
const rowVariants = (items: readonly Item[], bounds: Bounds): Row[] => {
  const apart = inOneRow(
    items.map(item => worthKeeping(variantsOf(item, bounds), bounds).map(v => rowOf(item.id, v))),
    bounds,
  );
  if (items.length < 2) {
    return apart;
  }
  if (!items.every(isLeaf)) {
    // Those that forked nothing share columns only with their neighbors, so the order holds.
    const runs = items.flatMap((item, index) => {
      if (!isLeaf(item)) {
        return [[item]];
      }
      if (items.slice(0, index).slice(-1).some(isLeaf)) {
        return [];
      }
      const next = items.findIndex((other, at) => at > index && !isLeaf(other));
      return [items.slice(index, next < 0 ? undefined : next)];
    });
    return runs.length === items.length
      ? apart
      : worthKeeping(
          [
            ...apart,
            ...inOneRow(
              runs.map(run => rowVariants(run, bounds)),
              bounds,
            ),
          ],
          bounds,
        );
  }
  /* Forks of one kind are drawn to one size, so a fan-out reads as one. */
  const least = Math.max(...items.map(item => item.least));
  const lines = Math.max(...items.map(item => item.lines));
  const isClosed = items.every(item => item.isClosed);
  const alike = boxSizes({ isClosed, least, lines }, 8);
  const even = alike.map(size =>
    beside(items.map(item => rowOf(item.id, boxVariant(item, { ...size })))),
  );
  const columns = [2, 3, 4]
    .filter(deep => items.length >= deep)
    .flatMap(deep =>
      alike.map(({ cost, h, w }) =>
        comb(
          Array.from({ length: Math.ceil(items.length / deep) }, (_column, index) =>
            items.slice(index * deep, (index + 1) * deep).map(({ id }) => ({ h, id })),
          ),
          w,
          cost * items.length + deep * 2,
        ),
      ),
    );
  return worthKeeping([...even, ...columns], bounds);
};

/**
 * Connects every point of `from` to every entry of a row through one bus.
 */
const fork = (from: readonly Point[], row: Row, x: number, y: number): Wire[] => {
  const [first] = from;
  return row.entries.flatMap(({ head, to, x: dx }, index) => {
    const entry = { x: x + dx, y };
    const starts = index === 0 ? from : [first];
    return starts.map(
      (start): Wire => ({
        head,
        points: [start, { x: start.x, y: y - 2 }, { x: entry.x, y: y - 2 }, { ...entry, y: y - 1 }],
        to,
      }),
    );
  });
};

/**
 * Hangs the stages a node forked under its box, each stage fed by the one before. The box stays at
 * the left whatever it forks, so it never moves for what comes under it.
 */
const hang = (
  item: Item,
  size: { cost: number; h: number; w: number },
  rows: readonly Row[],
): Variant => ({
  box: { h: size.h, w: size.w, x: 0, y: 0 },
  cost: size.cost + rows.reduce((sum, { cost }) => sum + cost, 0),
  h: size.h + rows.reduce((sum, { h }) => sum + h + ForkRows, 0),
  place: (x, y) => {
    const pieces = [boxVariant(item, size).place(x, y)];
    let top = y + size.h;
    let from: Point[] = [{ x: middle(x, size.w), y: top - 1 }];
    for (const row of rows) {
      top += ForkRows;
      pieces.push({ boxes: [], folded: [], wires: fork(from, row, x, top) }, row.place(x, top));
      from = row.exits.map(exit => ({ x: x + exit.x, y: top + exit.h - 1 }));
      top += row.h;
    }
    return merge(...pieces);
  },
  w: Math.max(size.w, ...rows.map(row => row.w)),
});

/**
 * Puts a node's box to the left of the one thing it started, joined by an arrow, over what that
 * forked where there is room.
 */
const chain = (
  item: Item,
  size: { cost: number; h: number; w: number },
  next: Item,
  after: Variant,
): Variant => {
  const shift = size.w + ChainGap;
  return {
    box: { h: size.h, w: size.w, x: 0, y: 0 },
    cost: size.cost + after.cost,
    h: Math.max(size.h, after.h),
    place: (x, y) =>
      merge(boxVariant(item, size).place(x, y), after.place(x + shift, y), {
        boxes: [],
        folded: [],
        wires: [
          {
            head: '▶',
            points: [
              { x: x + size.w - 1, y: y + 1 },
              { x: x + shift - 1, y: y + 1 },
            ],
            to: next.id,
          },
        ],
      }),
    w: shift + after.w,
  };
};

/**
 * Lists the ways to draw a node over the stages given.
 */
const drawnWith = (item: Item, stages: readonly (readonly Item[])[], bounds: Bounds): Variant[] => {
  const sizes = boxSizes(item, stages.length === 0 ? 10 : 5, stages.length > 0);
  if (stages.length === 0) {
    return sizes.map(size => boxVariant(item, size));
  }
  const under: Bounds = { h: bounds.h - 2 - ForkRows, w: bounds.w };
  const groups = stages.map(stage => rowVariants(stage, under));
  const stacks = groups.reduce<{ cost: number; h: number; rows: Row[]; w: number }[]>(
    (all, rows) =>
      worthKeeping(
        all.flatMap(stack =>
          rows.map(row => ({
            cost: stack.cost + row.cost,
            h: stack.h + row.h + ForkRows,
            rows: [...stack.rows, row],
            w: Math.max(stack.w, row.w),
          })),
        ),
        bounds,
      ),
    [{ cost: 0, h: 0, rows: [], w: 0 }],
  );
  const hung = sizes.flatMap(size => stacks.map(({ rows }) => hang(item, size, rows)));
  const [only, ...others] = stages.flat();
  const chained =
    others.length > 0
      ? []
      : variantsOf(only, bounds).flatMap(after =>
          sizes
            // What hangs under the next box needs the rows below this one free.
            .filter(size => size.h <= after.box.h)
            .map(size => chain(item, size, only, after)),
        );
  return worthKeeping(
    [...chained, ...hung.map(variant => ({ ...variant, cost: variant.cost + 1 }))],
    bounds,
  );
};

/**
 * Defines what it costs a finished fork to give up its place for a small box wherever there is
 * room: little once its whole row is over, and much while what it ran beside is still at work.
 */
const ToldCost = { alone: 0.4, beside: 3 } as const;

/**
 * Lists the ways to draw a node with everything it forked. Forks that are over can give up their
 * places, oldest first.
 */
const variantsOf = (item: Item, bounds: Bounds): Variant[] => {
  const stages = item.stages.filter(stage => stage.length > 0);
  const isOver = stages.every(stage => stage.every(({ isClosed }) => isClosed));
  if (item.isClosed || item.keepsForks || isOver) {
    return worthKeeping(drawnWith(item, stages, bounds), bounds);
  }
  const closed = stages
    .flat()
    .filter(({ isClosed, isDone }) => isClosed || isDone)
    .sort((a, b) => Number(b.isClosed) - Number(a.isClosed) || a.touched - b.touched);
  return worthKeeping(
    Array.from({ length: closed.length + 1 }, (_fork, told) => {
      const gone = new Set(closed.slice(0, told));
      const toldCost = [...gone].reduce(
        (sum, { isClosed }) => sum + (isClosed ? ToldCost.alone : ToldCost.beside),
        0,
      );
      const left = stages
        .map(stage => stage.filter(child => !gone.has(child)))
        .filter(stage => stage.length > 0);
      return drawnWith(item, left, bounds).map(variant => ({
        ...variant,
        cost: variant.cost + toldCost,
      }));
    }).flat(),
    bounds,
  );
};

/**
 * Flows finished branches down columns in the order they finished, the oldest folded into one box
 * where they do not all fit.
 */
const finishedRows = (items: readonly Item[], room: Bounds): Row[] => {
  if (items.length === 0) {
    return [{ cost: 0, entries: [], exits: [], h: 0, place: () => merge(), w: 0 }];
  }
  const mostLines = Math.max(...items.map(({ lines }) => lines));
  return Array.from({ length: 6 }, (_count, index) => index + 1).flatMap(count =>
    Array.from({ length: mostLines }, (_lines, index) => index + 1).flatMap(cap => {
      const flow = (from: number): null | { h: number; id: string }[][] => {
        const boxes = [
          ...(from > 0 ? [{ h: 3, id: FoldedId }] : []),
          ...items.slice(from).map(({ id, lines }) => ({ h: 2 + Math.min(cap, lines), id })),
        ];
        const columns: { h: number; id: string }[][] = [[]];
        let used = 0;
        for (const box of boxes) {
          if (used + box.h > room.h) {
            columns.push([]);
            used = 0;
          }
          columns.at(-1)?.push(box);
          used += box.h;
        }
        return columns.length <= count && boxes.every(({ h }) => h <= room.h) ? columns : null;
      };

      const leftOut = items.reduce((sum, { lines }) => sum + Math.max(0, lines - cap), 0) * 0.25;
      for (let from = 0; from < items.length; from += 1) {
        const columns = flow(from);
        if (columns !== null) {
          return [
            comb(
              columns,
              ChipWidth,
              leftOut + from * 1.5,
              items.slice(0, from).map(({ id }) => id),
            ),
          ];
        }
      }
      return [];
    }),
  );
};

/**
 * Draws a developer's session at the left with its finished branches under it, and the branches
 * still running on a rail to its right. They may keep the column the first of them was in, though
 * the branch before it is over, and the rail's rows, though only one is left.
 */
const rootVariants = (root: Item, bounds: Bounds, was: ReadonlyMap<string, Point>): Variant[] => {
  const branches = root.stages.flat();
  const open = branches.filter(({ isClosed }) => !isClosed);
  const closed = branches.filter(({ isClosed }) => isClosed).sort((a, b) => a.touched - b.touched);
  // With nothing finished yet, what runs has the room under the session too.
  const spread = closed.length === 0 && open.length > 0 ? variantsOf(root, bounds) : [];
  const size = { cost: 0, h: 2 + Math.max(1, Math.min(3, root.lines)), w: ChipWidth + 2 };
  const towers = worthKeeping(
    finishedRows(closed, { h: bounds.h - size.h - 1, w: bounds.w }),
    bounds,
  );
  const [only, ...more] = open;
  const kept = was.get(open.at(0)?.id ?? '');
  const places = towers.flatMap(tower => {
    const left = Math.max(size.w, tower.w);
    return (more.length > 0 ? [true] : [false, true]).flatMap(isRail =>
      [...new Set([left + ChainGap, Math.max(left + ChainGap, kept?.x ?? 0)])].map(x0 => ({
        isRail,
        left,
        tower,
        x0,
      })),
    );
  });
  const railed = places.flatMap(({ isRail, left, tower, x0 }): Variant[] => {
    const railRows = isRail ? 3 : 0;
    const room: Bounds = { h: bounds.h - railRows, w: bounds.w - x0 };
    const rows: Row[] =
      open.length === 0
        ? []
        : more.length > 0
          ? rowVariants(open, room)
          : worthKeeping(variantsOf(only, room), room).map(v => ({
              ...rowOf(only.id, v),
              entries: [
                isRail
                  ? { head: '▼' as const, to: only.id, x: middle(0, v.box.w) }
                  : { head: '▶' as const, to: only.id, x: -1 },
              ],
            }));

    const finish = (row: null | Row): Variant => ({
      box: { h: size.h, w: size.w, x: 0, y: 0 },
      cost: tower.cost + (row?.cost ?? 0) + (isRail && more.length === 0 ? 0.5 : 0),
      h: Math.max(size.h + (tower.h > 0 ? 1 + tower.h : 0), (row?.h ?? 0) + railRows),
      place: (x, y) => {
        const start = { x: x + size.w - 1, y: y + 1 };
        const pieces = [
          boxVariant(root, size).place(x, y),
          tower.place(x, y + size.h + 1),
          {
            boxes: [],
            folded: [],
            wires: tower.entries.map(
              ({ to, x: dx }): Wire => ({
                head: null,
                points: [
                  { x: x + 2, y: y + size.h - 1 },
                  { x: x + 2, y: y + size.h },
                  { x: x + dx, y: y + size.h },
                  { x: x + dx, y: y + size.h + 1 },
                ],
                to,
              }),
            ),
          },
        ];
        if (row !== null) {
          pieces.push(row.place(x + x0, y + railRows), {
            boxes: [],
            folded: [],
            wires: row.entries.map(
              ({ head, to, x: dx }): Wire => ({
                head,
                points: isRail
                  ? [start, { x: x + x0 + dx, y: start.y }, { x: x + x0 + dx, y: start.y + 1 }]
                  : [start, { x: x + x0 + dx, y: start.y }],
                to,
              }),
            ),
          });
        }
        return merge(...pieces);
      },
      w: row === null ? left : x0 + row.w,
    });
    return open.length === 0 ? [finish(null)] : rows.map(finish);
  });
  return [...spread, ...railed];
};

/**
 * Defines what moving one box costs, against what an arrangement leaves unsaid. A viewer loses
 * their place each time a box jumps.
 */
const MoveCost = 0.8;

/**
 * Defines how many arrangements are weighed against the one on screen.
 */
const MostWeighed = 80;

/**
 * Counts the nodes of a branch whose work goes on.
 */
const atWork = ({ isClosed, isDone, stages }: Item): number =>
  (isClosed || isDone ? 0 : 1) + stages.flat().reduce((sum, next) => sum + atWork(next), 0);

const withoutKeptForks = (item: Item): Item => ({
  ...item,
  keepsForks: false,
  stages: item.stages.map(stage => stage.map(withoutKeptForks)),
});

const withShrunk = (root: Item, shrunk: readonly Item[]): Item => ({
  ...root,
  stages: root.stages.map(stage =>
    stage.map(branch => (shrunk.includes(branch) ? { ...branch, isClosed: true } : branch)),
  ),
});

/**
 * Lists what can be drawn of a session, each asking for less room than the one before: everything,
 * then a review without its finished readers, then one branch at work shrunk, the one with the
 * least going on first, then more of them.
 */
const everSmaller = (root: Item): Item[] => {
  const leaner = withoutKeptForks(root);
  const open = leaner.stages
    .flat()
    .filter(({ isClosed }) => !isClosed)
    .sort((a, b) => atWork(a) - atWork(b) || a.touched - b.touched);
  return [
    root,
    leaner,
    ...open.map(branch => withShrunk(leaner, [branch])),
    ...open.slice(1).map((_branch, index) => withShrunk(leaner, open.slice(0, index + 2))),
  ];
};

/**
 * Places everything asked for, or returns null where it does not fit. Boxes stay where `before` had
 * them unless moving them says enough more.
 */
const placedIn = (root: Item, rect: Rect, before: readonly PlacedBox[]): FittedChart | null => {
  const bounds: Bounds = { h: rect.h, w: rect.w };
  const was = new Map(before.map(({ id, x, y }) => [id, { x, y }]));
  return (
    rootVariants(
      root,
      bounds,
      new Map([...was].map(([id, { x, y }]) => [id, { x: x - rect.x, y: y - rect.y }])),
    )
      .filter(({ h, w }) => h <= bounds.h && w <= bounds.w)
      .sort((a, b) => a.cost - b.cost || a.w * a.h - b.w * b.h)
      .slice(0, before.length === 0 ? 1 : MostWeighed)
      .map(({ cost, place }) => {
        const pieces = place(rect.x, rect.y);
        const moved = pieces.boxes.filter(({ id, x, y }) => {
          const at = was.get(id);
          return at !== undefined && (at.x !== x || at.y !== y);
        }).length;
        return { chart: { ...pieces, cost }, weight: cost + moved * MoveCost };
      })
      .reduce<null | { chart: FittedChart; weight: number }>(
        (least, option) => (least === null || option.weight < least.weight ? option : least),
        null,
      )?.chart ?? null
  );
};

/**
 * Defines what each step down to a smaller drawing costs, more than any words left unsaid.
 */
const SmallerCost = 20;

/**
 * Places a developer's session and everything it forked in the room there is. Finished branches
 * shrink first, then fold, and only where even that is not enough does work under way give up its
 * boxes.
 */
export const layoutChart = (
  root: Item,
  rect: Rect,
  before: readonly PlacedBox[] = [],
): FittedChart => {
  for (const [step, asked] of everSmaller(root).entries()) {
    const fitted = placedIn(asked, rect, before);
    if (fitted !== null) {
      return { ...fitted, cost: fitted.cost + step * SmallerCost };
    }
  }
  return {
    boxes: [
      {
        h: Math.min(3, rect.h),
        id: root.id,
        w: Math.min(rect.w, root.least),
        x: rect.x,
        y: rect.y,
      },
    ],
    cost: Number.MAX_SAFE_INTEGER,
    folded: root.stages.flat().map(({ id }) => id),
    wires: [],
  };
};
