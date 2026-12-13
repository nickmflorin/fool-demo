import type { FrameContext } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment, Style } from './grid.ts';
import type { ChartContext } from '../agents-view/boxes.ts';
import type { Chart, FittedChart, Item, PlacedBox, Point } from '../agents-view/layout.ts';
import type { Direction } from '../agents-view/select.ts';
import type { TreeNode } from '../tree.ts';
import type { Key } from 'ink';

import {
  drawJoint,
  drawNodeBox,
  heldBy,
  MarkedKinds,
  measure,
  stateMark,
  targetOf,
  titleOf,
  toldBy,
} from '../agents-view/boxes.ts';
import { itemOf, startedBy } from '../agents-view/items.ts';
import { FoldedId, layoutChart } from '../agents-view/layout.ts';
import { crossingsIn, numberOf } from '../agents-view/links.ts';
import { cellsOn, routeBetween } from '../agents-view/route.ts';
import { boxToward } from '../agents-view/select.ts';
import { nodeAt, rootAt } from '../flow.ts';
import { lookup } from '../lookup.ts';
import { plainStep, plural } from '../words.ts';

import { drawFooter, drawHeader, segmentsWidth } from './chrome.ts';
import { clip } from './grid.ts';
import { kindLegend, markedName } from './marks.ts';
import { developerColor, Palette, span } from './theme.ts';
import { ancestry, drawLines, followedAgent, rulesLoaded, treeLines } from './tree.ts';
import { Wires } from './wires.ts';

const TreeWidth = 44;
const DetailRows = 7;

/**
 * Defines the columns from which the work tree has a column of its own beside the chart.
 */
const TreeFrom = 170;

interface Half {
  chart: Chart;
  developer: string;
  rect: Rect;
  tree: null | Rect;
}

/**
 * Defines where the charts already laid out are kept, by what they were laid out from: a run draws
 * many frames between one fork and the next.
 */
const laidOut = new Map<string, FittedChart>();

const MostLaidOut = 64;

const layoutOnce = (item: Item, rect: Rect): FittedChart => {
  const key = JSON.stringify([item, rect]);
  const known = laidOut.get(key);
  if (known !== undefined) {
    return known;
  }
  if (laidOut.size >= MostLaidOut) {
    laidOut.clear();
  }
  const chart = layoutChart(item, rect);
  laidOut.set(key, chart);
  return chart;
};

/**
 * Lays one developer's half out, or nothing where their session has not started.
 */
const chartOf = (ctx: ChartContext, developer: string, rect: Rect): FittedChart => {
  const { tree } = ctx.state;
  const root = nodeAt(tree, rootAt(tree, developer) ?? '');
  return root === undefined || root.started > ctx.display
    ? { boxes: [], cost: 0, folded: [], wires: [] }
    : layoutOnce(itemOf(tree, root, ctx.display, measure), rect);
};

const regionsOf = ({
  cols,
  rows,
}: Pick<FrameContext, 'cols' | 'rows'>): { area: Rect; detailH: number; treeW: number } => {
  const detailH = rows >= 44 ? DetailRows : 0;
  return {
    area: { h: rows - 2 - detailH, w: cols, x: 0, y: 1 },
    detailH,
    treeW: cols >= TreeFrom ? TreeWidth : 0,
  };
};

/**
 * Splits the chart's rows between the developers: evenly, unless one needs more to say all it has.
 */
const halvesOf = (ctx: ChartContext): Half[] => {
  const { area, treeW } = regionsOf(ctx);
  const developers = ctx.state.tree.developers.map(({ login }) => login);
  const rows = area.h - (developers.length - 1);

  const draw = (heights: readonly number[]): { cost: number; halves: Half[] } => {
    let y = area.y;
    let cost = 0;
    const halves = developers.map((developer, index): Half => {
      const h = heights.at(index) ?? 0;
      const rect = { h, w: area.w - treeW, x: area.x + treeW, y };
      const { cost: own, ...chart } = chartOf(ctx, developer, rect);
      cost += own;
      const tree = treeW === 0 ? null : { h, w: treeW - 2, x: area.x, y };
      y += h + 1;
      return { chart, developer, rect, tree };
    });
    return { cost, halves };
  };

  const even = Math.floor(rows / Math.max(1, developers.length));
  if (developers.length !== 2) {
    return draw(developers.map(() => even)).halves;
  }
  return [0, 4, -4, 8, -8]
    .filter(shift => even - Math.abs(shift) >= 10)
    .map(shift => ({
      shift,
      ...draw([even + shift, rows - even - shift]),
    }))
    .reduce((best, option) =>
      option.cost + Math.abs(option.shift) * 0.4 < best.cost + Math.abs(best.shift) * 0.4
        ? option
        : best,
    ).halves;
};

/**
 * Returns the node the view is on: the one picked, else the agent the run is at its busiest in,
 * whichever developer started it.
 */
const focusedNode = (ctx: ChartContext & Pick<FrameContext, 'desk'>): TreeNode | undefined =>
  ctx.desk.tree.follow
    ? ctx.state.tree.developers
        .flatMap(({ login }) => followedAgent(ctx.state.tree, login, ctx.display) ?? [])
        .sort(
          (a, b) =>
            Number(a.ended !== null) - Number(b.ended !== null) ||
            (b.ended ?? b.started) - (a.ended ?? a.started),
        )
        .at(0)
    : nodeAt(ctx.state.tree, ctx.desk.tree.cursor ?? '');

/**
 * Finds the box that stands for a node: its own, or the nearest one over it.
 */
const boxFor = (ctx: ChartContext, halves: readonly Half[], id: string): PlacedBox | undefined => {
  const node = nodeAt(ctx.state.tree, id);
  const boxes = new Map(halves.flatMap(({ chart }) => chart.boxes.map(box => [box.id, box])));
  return node === undefined
    ? undefined
    : ancestry(ctx.state.tree, node)
        .reverse()
        .flatMap(({ id: at }) => boxes.get(at) ?? [])
        .at(0);
};

/**
 * Handles one key in the agents view: an arrow moves to the box in that direction, f follows the
 * run again and esc leaves.
 */
export const agentsKey = (
  ctx: ChartContext & Pick<FrameContext, 'desk'>,
  input: string,
  key: Key,
): 'handled' | 'out' | 'unhandled' => {
  if (key.escape) {
    return 'out';
  }
  if (input === 'f') {
    ctx.desk.tree = { ...ctx.desk.tree, follow: true };
    return 'handled';
  }
  const direction: Direction | null = key.upArrow
    ? 'up'
    : key.downArrow
      ? 'down'
      : key.leftArrow
        ? 'left'
        : key.rightArrow
          ? 'right'
          : null;
  if (direction === null) {
    return 'unhandled';
  }
  const halves = halvesOf(ctx);
  const boxes = halves.flatMap(({ chart }) => chart.boxes).filter(({ id }) => id !== FoldedId);
  const node = focusedNode(ctx);
  const from = (node === undefined ? undefined : boxFor(ctx, halves, node.id)) ?? boxes.at(0);
  const to = from === undefined ? null : (boxToward(boxes, from, direction) ?? from);
  if (to !== null) {
    ctx.desk.tree = { ...ctx.desk.tree, cursor: to.id, follow: false };
  }
  return 'handled';
};

const drawHalf = (grid: Grid, ctx: FrameContext, half: Half, focus: string | undefined): void => {
  const { tree } = ctx.state;
  const wires = new Wires();
  const placed = new Set(half.chart.boxes.map(({ id }) => id));
  // Live connectors go on last, so a bus shared with finished work keeps the live color.
  const styled = half.chart.wires
    .map(wire => {
      const node = nodeAt(tree, wire.to);
      const isLive = node?.ended === null;
      const style: Style =
        node !== undefined && heldBy(ctx, node) !== null
          ? { fg: Palette.amber }
          : { fg: isLive ? developerColor(ctx.state, half.developer) : Palette.faint };
      return { isLive, style, wire };
    })
    .sort((a, b) => Number(a.isLive) - Number(b.isLive));
  for (const { style, wire } of styled) {
    wires.path(wire.points, style, wire.head);
  }
  for (const box of half.chart.boxes) {
    const node = nodeAt(tree, box.id);
    if (node !== undefined) {
      drawNodeBox(grid, ctx, box, node, {
        isSelected: box.id === focus,
        told: toldBy(ctx, node, placed),
      });
    } else if (box.id === FoldedId) {
      grid.box(box.x, box.y, box.w, box.h, { fg: Palette.faint });
      grid.put(
        box.x + 2,
        box.y + 1,
        clip(
          `✓ ${plural(half.chart.folded.length, 'earlier branch', 'earlier branches')}`,
          box.w - 4,
        ),
        { fg: Palette.muted },
      );
    }
  }
  wires.draw(grid);
  for (const { points } of half.chart.wires) {
    const start = points.at(0);
    const box = half.chart.boxes.find(
      ({ h, w, x, y }) =>
        start !== undefined && start.x >= x && start.x < x + w && start.y >= y && start.y < y + h,
    );
    const node = box === undefined ? undefined : nodeAt(tree, box.id);
    if (start !== undefined && box !== undefined && node !== undefined) {
      drawJoint(grid, ctx, box, start, node, box.id === focus);
    }
  }
};

/**
 * Draws a line from each review of a colleague's pull request to the session that wrote it, across
 * the two halves, and returns where each leaves its box.
 */
const drawCrossings = (
  grid: Grid,
  ctx: FrameContext,
  halves: readonly Half[],
  area: Rect,
): { at: Point; box: PlacedBox }[] => {
  const heads = halves.flatMap(({ chart }) =>
    chart.wires.flatMap(({ head, points }): Rect[] => {
      const end = points.at(-1);
      return head === null || end === undefined ? [] : [{ h: 1, w: 1, ...end }];
    }),
  );
  // A line crossing an arrowhead would hide which box the arrow leads to.
  const boxes = [...halves.flatMap(({ chart }) => chart.boxes), ...heads];
  const starts: { at: Point; box: PlacedBox }[] = [];
  const taken = new Set(
    halves.flatMap(({ chart }) => chart.wires.flatMap(({ points }) => cellsOn(points))),
  );
  for (const crossing of crossingsIn(ctx.state, ctx.display)) {
    const from = boxFor(ctx, halves, crossing.node);
    const written = writerOf(ctx, crossing);
    const to = written === undefined ? undefined : boxFor(ctx, halves, written.id);
    if (
      nodeAt(ctx.state.tree, crossing.node)?.ended !== null ||
      from === undefined ||
      to === undefined
    ) {
      continue;
    }
    const isDown = from.y < to.y;

    const edge = (box: PlacedBox, isBottom: boolean, dx: number): Point => ({
      x: box.x + Math.min(box.w - 3, Math.max(2, Math.floor(box.w * dx))),
      y: isBottom ? box.y + box.h : box.y - 1,
    });

    const start = edge(from, isDown, 0.8);
    const route = routeBetween(start, edge(to, !isDown, 0.8), area, boxes, taken);
    if (route === null) {
      continue;
    }
    // The line starts on the box's own edge, which is drawn over it.
    const path = [{ ...start, y: start.y + (isDown ? -1 : 1) }, ...route];
    starts.push({ at: { ...start, y: start.y + (isDown ? -1 : 1) }, box: from });
    const wires = new Wires();
    const style: Style = { bold: true, fg: developerColor(ctx.state, crossing.reviewer) };
    wires.path(path, style, isDown ? '▼' : '▲');
    wires.draw(grid);
    cellsOn(path).forEach(cell => taken.add(cell));
    labelPath(grid, path, ` reviews #${crossing.pullRequest} `, style);
  }
  return starts;
};

const labelPath = (grid: Grid, path: readonly Point[], text: string, style: Style): void => {
  const run = path
    .slice(1)
    .map((to, index) => ({ from: path.at(index) ?? to, to }))
    .find(({ from, to }) => from.y === to.y && Math.abs(from.x - to.x) > text.length + 2);
  if (run !== undefined) {
    const x = Math.min(run.from.x, run.to.x);
    const size = Math.abs(run.from.x - run.to.x);
    grid.put(x + Math.floor((size - text.length) / 2) + 1, run.from.y, text, style);
  }
};

/**
 * Finds the session that wrote a pull request: the author's newest node that names its issue or its
 * number, else the author's own session.
 */
const writerOf = (
  ctx: FrameContext,
  { author, pullRequest }: { author: string; pullRequest: number },
): TreeNode | undefined => {
  const { pullRequests, tree } = ctx.state;
  const issue = lookup(pullRequests, pullRequest)?.issue ?? null;
  const own = Object.values(tree.nodes).filter(node => {
    if (node.developer !== author || node.started > ctx.display || node.parent === null) {
      return false;
    }
    switch (node.kind) {
      case 'agent':
      case 'step':
        return false;
      case 'session':
        return numberOf(node) === issue;
      case 'skill':
        return node.name !== 'pr-reviewing' && numberOf(node) === pullRequest;
    }
  });
  return (
    own.find(({ ended }) => ended === null) ??
    own.at(-1) ??
    nodeAt(tree, rootAt(tree, author) ?? '')
  );
};

const drawDetail = (
  grid: Grid,
  ctx: FrameContext,
  rect: Rect,
  node: TreeNode | undefined,
): void => {
  grid.put(rect.x, rect.y, '─'.repeat(rect.w), { fg: Palette.faint });
  const legend = [{ text: ' ' }, ...kindLegend(['session', 'skill', 'agent']), { text: ' ' }];
  grid.segments(rect.x + rect.w - segmentsWidth(legend) - 1, rect.y, legend);
  if (node === undefined) {
    return;
  }
  const path = ancestry(ctx.state.tree, node).slice(0, -1).map(titleOf).join(' › ');
  grid.segments(rect.x + 1, rect.y, [
    { text: ' ' },
    ...markedName(MarkedKinds[node.kind], titleOf(node)),
    { text: ' ' },
  ]);
  const columnW = Math.floor((rect.w - 4) / 3);

  const lineOf = (step: TreeNode): Segment[] => [
    stateMark(ctx, step),
    { fg: Palette.text, text: ` ${plainStep(step.name)}` },
  ];

  const started = startedBy(ctx.state.tree, node, ctx.display);
  const steps = started.steps.map(lineOf);
  const findings = started.steps
    .filter(({ name }) => ` ${plainStep(name)}`.includes(' found '))
    .map(lineOf);

  const forkWords = (fork: TreeNode): string =>
    [titleOf(fork), targetOf(ctx.state.tree, fork), fork.summary].filter(Boolean).join(' · ');

  const forks = started.forks.map((fork): Segment[] => [
    stateMark(ctx, fork),
    {
      fg: Palette.text,
      text: ` ${forkWords(fork)}`,
    },
  ]);
  const loaded = rulesLoaded(node);
  const topics = Object.entries(node.topics)
    .sort((a, b) => b[1] - a[1])
    .map(([topic, count]) => `${topic} ×${count}`)
    .join(' · ');
  const about: Segment[][] = [
    [{ fg: Palette.muted, text: path }],
    [
      stateMark(ctx, node),
      { bold: true, text: ` ${targetOf(ctx.state.tree, node) || (node.detail ?? '')}` },
    ],
    [
      {
        fg: Palette.muted,
        text: [span((node.endedLog ?? ctx.runClock) - node.startedLog), node.model, node.summary]
          .filter(Boolean)
          .join(' · '),
      },
    ],
    ...(loaded > 0
      ? [[...markedName('rule', plural(loaded, 'rule')), { fg: Palette.muted, text: ` ${topics}` }]]
      : []),
  ];
  const columns: { lines: Segment[][]; title: string }[] = [
    { lines: about, title: 'WHAT IT IS ON' },
    { lines: steps.slice(-(rect.h - 2)), title: 'LAST STEPS' },
    findings.length > 0
      ? { lines: findings.slice(-(rect.h - 2)), title: 'FINDINGS' }
      : { lines: forks.slice(-(rect.h - 2)), title: 'WHAT IT STARTED' },
  ];
  columns.forEach(({ lines, title }, index) => {
    const x = rect.x + 1 + index * (columnW + 1);
    grid.put(x, rect.y + 1, title, { fg: Palette.title });
    (lines.length === 0 ? [[{ fg: Palette.muted, text: 'nothing yet' }]] : lines)
      .slice(0, rect.h - 2)
      .forEach((line, row) =>
        grid.segments(
          x,
          rect.y + 2 + row,
          line.map(part => ({ ...part, text: clip(part.text, columnW - 2) })),
          columnW - 1,
        ),
      );
  });
};

const drawTreeColumn = (
  grid: Grid,
  ctx: FrameContext,
  half: Half,
  focus: string | undefined,
): void => {
  if (half.tree === null) {
    return;
  }
  const { tree } = ctx.state;
  const lines = treeLines(tree, rootAt(tree, half.developer), ctx.display, [], {
    room: half.tree.h,
    rules: false,
    steps: false,
  });
  const cursor = lines.findIndex(({ node }) => node.id === focus);
  const last = Math.max(0, lines.length - half.tree.h);
  const top =
    cursor === -1 ? last : Math.min(last, Math.max(0, cursor - Math.floor(half.tree.h / 2)));
  drawLines(grid, ctx, half.tree, lines, top, cursor === -1 ? null : cursor);
  for (let row = 0; row < half.tree.h; row += 1) {
    grid.put(half.tree.x + half.tree.w, half.tree.y + row, '│', { fg: Palette.faint });
  }
};

/**
 * Draws the agents view: both developers' sessions and everything they forked as one flowchart,
 * their work tree beside it, and the selected box's details under it. Returns the header's blank
 * span, where a toast goes.
 */
export const drawAgentsView = (grid: Grid, ctx: FrameContext): { w: number; x: number } => {
  const gap = drawHeader(grid, ctx);
  const { area, detailH, treeW } = regionsOf(ctx);
  const halves = halvesOf(ctx);
  const node = focusedNode(ctx);
  const focus = node === undefined ? undefined : boxFor(ctx, halves, node.id)?.id;
  halves.forEach((half, index) => {
    if (index > 0) {
      grid.put(0, half.rect.y - 1, '─'.repeat(ctx.cols), { fg: Palette.faint });
    }
  });
  // The connectors within a half go over the lines between the two, so a crossing stays whole.
  const starts = drawCrossings(grid, ctx, halves, { ...area, w: area.w - treeW, x: treeW });
  for (const half of halves) {
    drawTreeColumn(grid, ctx, half, node?.id);
    drawHalf(grid, ctx, half, focus);
  }
  for (const { at, box } of starts) {
    const from = nodeAt(ctx.state.tree, box.id);
    if (from !== undefined) {
      drawJoint(grid, ctx, box, at, from, box.id === focus);
    }
  }
  if (detailH > 0) {
    drawDetail(grid, ctx, { h: detailH, w: ctx.cols, x: 0, y: area.y + area.h }, node);
  }
  drawFooter(grid, ctx);
  return gap;
};
