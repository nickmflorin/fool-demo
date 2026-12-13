import type { Measure } from './items.ts';
import type { Item } from './layout.ts';
import type { FrameContext } from '../render/context.ts';
import type { Rect } from '../render/effects.ts';
import type { Grid, Segment, Style } from '../render/grid.ts';
import type { MarkedKind } from '../render/marks.ts';
import type { TreeKind, TreeNode, WorkTree } from '../tree.ts';

import { clip, fit, width } from '../render/grid.ts';
import { GuardMarks, KindMarks } from '../render/marks.ts';
import { developerColor, Palette, span } from '../render/theme.ts';
import { ancestry, readsOnly, rulesLoaded, spinner } from '../render/tree.ts';
import { shownState, waiting } from '../tree.ts';
import { plainStep, plural } from '../words.ts';

import { isQuiet, startedBy } from './items.ts';
import { numberOf } from './links.ts';

/**
 * Defines what the boxes depend on: the run, the moment and the size of the screen.
 */
export type ChartContext = Pick<FrameContext, 'cols' | 'display' | 'rows' | 'runClock' | 'state'>;

/**
 * Defines the corners and the sides a box is drawn with: heavy for the one selected.
 */
const Frames = {
  heavy: { bottom: '━', corners: ['┏', '┓', '┗', '┛'], side: '┃' },
  light: { bottom: '─', corners: ['┌', '┐', '└', '┘'], side: '│' },
} as const;

/**
 * Returns the name a box is titled with: the agent's own, the skill's, or the session's.
 */
export const titleOf = (node: TreeNode): string => {
  switch (node.kind) {
    case 'agent':
    case 'skill':
    case 'step':
      return node.name;
    case 'session':
      return node.parent === null ? (node.name.split(' · ')[0] ?? node.name) : node.name;
  }
};

/**
 * Returns what a node works on, in plain words, or nothing where the log does not say.
 */
export const targetOf = (tree: WorkTree, node: TreeNode): string => {
  if (node.label !== null && !node.name.endsWith(node.label)) {
    return plainStep(node.label);
  }
  switch (node.kind) {
    case 'agent':
    case 'skill': {
      // An agent given no label works on what the session or the skill around it does.
      const around = ancestry(tree, node)
        .slice(0, -1)
        .map(numberOf)
        .findLast(number => number !== null);
      return around === undefined ? '' : `#${around}`;
    }
    case 'session':
    case 'step':
      return '';
  }
};

const timeOf = (ctx: ChartContext, node: TreeNode): string =>
  span((node.endedLog ?? ctx.runClock) - node.startedLog);

const ifHeld = (node: TreeNode, words: string): null | string => {
  switch (node.state) {
    case 'done':
    case 'failed':
    case 'queued':
    case 'retrying':
    case 'running':
      return null;
    case 'held':
      return words;
  }
};

/**
 * Returns what holds a node, where something does: its own words for it, or the held step's.
 */
export const heldBy = (ctx: ChartContext, node: TreeNode): null | string => {
  if (node.ended !== null) {
    return null;
  }
  const step = startedBy(ctx.state.tree, node, ctx.display).steps.at(-1);
  return (
    ifHeld(node, node.detail ?? 'waiting for an answer') ??
    (step?.ended === null ? ifHeld(step, plainStep(step.detail ?? step.name)) : null)
  );
};

/**
 * Returns the mark a node's state is told by.
 */
export const stateMark = (ctx: ChartContext, node: TreeNode): Segment => {
  if (heldBy(ctx, node) !== null) {
    return { ...GuardMarks.held.style, text: GuardMarks.held.icon };
  }
  switch (shownState(ctx.state.tree, node)) {
    case 'done':
      return { fg: Palette.muted, text: '✓' };
    case 'failed':
      return { bold: true, fg: Palette.red, text: '✗' };
    case 'held':
      return { ...GuardMarks.held.style, text: GuardMarks.held.icon };
    case 'idle':
    case 'queued':
      return { fg: Palette.muted, text: '·' };
    case 'retrying':
    case 'running':
      return {
        bold: true,
        fg: developerColor(ctx.state, node.developer),
        text: spinner(ctx.display),
      };
  }
};

const borderOf = (ctx: ChartContext, node: TreeNode): Style => {
  if (heldBy(ctx, node) !== null) {
    return { bold: true, fg: Palette.amber };
  }
  switch (shownState(ctx.state.tree, node)) {
    case 'done':
    case 'idle':
    case 'queued':
      return node.parent === null
        ? { fg: developerColor(ctx.state, node.developer) }
        : { fg: Palette.faint };
    case 'failed':
      return { bold: true, fg: Palette.red };
    // A session with something held somewhere under it is not itself held.
    case 'held':
    case 'retrying':
    case 'running':
      return { bold: true, fg: developerColor(ctx.state, node.developer) };
  }
};

/**
 * Defines how many of its latest steps a box tells, newest first.
 */
const MostSteps = 6;

const idleWords = (node: TreeNode): string =>
  node.parent === null ? 'talks to Claude' : 'at work';

/**
 * Lists what a node's box says, the most needed first.
 */
const linesOf = (ctx: ChartContext, node: TreeNode, isClosed: boolean): Segment[][] => {
  const target = targetOf(ctx.state.tree, node);
  const mark = stateMark(ctx, node);
  const time = timeOf(ctx, node);
  if (isClosed || node.ended !== null) {
    const said = [target, node.summary ?? node.detail].filter(Boolean).join(' · ');
    return [
      [mark, { fg: Palette.muted, text: ` ${said === '' ? time : said}` }],
      ...(isClosed || said === ''
        ? []
        : [[{ fg: Palette.muted, text: [time, node.model].filter(Boolean).join(' · ') }]]),
    ];
  }
  const held = heldBy(ctx, node);
  const loaded = rulesLoaded(node);
  return [
    [
      mark,
      {
        bold: true,
        fg: Palette.text,
        text: ` ${target || (node.detail ?? idleWords(node))}`,
      },
    ],
    ...(held === null ? [] : [[{ bold: true, fg: Palette.amber, text: held }]]),
    [
      {
        fg: Palette.muted,
        text: [time, node.model, loaded > 0 ? plural(loaded, 'rule') : null]
          .filter(Boolean)
          .join(' · '),
      },
    ],
    ...startedBy(ctx.state.tree, node, ctx.display)
      .steps.reverse()
      .slice(0, MostSteps)
      .map((step, index): Segment[] => [
        stateMark(ctx, step),
        { fg: index === 0 ? Palette.text : Palette.muted, text: ` ${plainStep(step.name)}` },
      ]),
  ];
};

/**
 * Counts the lines a node's box keeps room for. The count depends on what the node is and never on
 * what it has said so far, so boxes move only when something starts or ends.
 */
const roomFor = (node: TreeNode): Pick<Item, 'keepsForks' | 'lines'> => {
  switch (node.kind) {
    case 'agent':
      return {
        keepsForks: true,
        lines: node.name === 'pr-reviewer' ? 4 : readsOnly(node) ? 3 : 6,
      };
    case 'session':
    case 'skill':
    case 'step':
      return { keepsForks: false, lines: 2 };
  }
};

/**
 * Measures what a node's box needs.
 */
export const measure: Measure = (node, isClosed) => ({
  ...roomFor(node),
  least: Math.max(18, width(titleOf(node)) + 7),
  ...(isClosed ? { lines: 1 } : {}),
});

/**
 * Defines the mark each kind of node is titled with. A step is something an agent did.
 */
export const MarkedKinds = {
  agent: 'agent',
  session: 'session',
  skill: 'skill',
  step: 'agent',
} as const satisfies Record<TreeKind, MarkedKind>;

const titleStyle = (ctx: ChartContext, node: TreeNode): Style => {
  switch (node.kind) {
    case 'agent':
    case 'skill':
    case 'step':
      return KindMarks[MarkedKinds[node.kind]].style;
    case 'session':
      return { bold: true, fg: developerColor(ctx.state, node.developer) };
  }
};

const tidy = (parts: readonly Segment[], room: number): Segment[] => {
  let left = room;
  return parts.flatMap(part => {
    const text = clip(part.text, Math.max(0, left));
    left -= width(text);
    return text === '' ? [] : [{ ...part, text }];
  });
};

/**
 * Draws one node's box: its name in the top edge, then what it is on, how long it has run and what
 * it came to. `told` are the finished forks it names in its own lines, having no box of their own.
 */
export const drawNodeBox = (
  grid: Grid,
  ctx: ChartContext,
  { h, w, x, y }: Rect,
  node: TreeNode,
  { isSelected, told }: { isSelected: boolean; told: readonly TreeNode[] },
): void => {
  const isClosed = node.parent !== null && isQuiet(ctx.state.tree, node, ctx.display);
  const style = isSelected ? { ...borderOf(ctx, node), bold: true } : borderOf(ctx, node);
  const {
    bottom,
    corners: [topLeft, topRight, lowLeft, lowRight],
    side,
  } = isSelected ? Frames.heavy : Frames.light;
  grid.put(x, y, `${topLeft}${bottom.repeat(w - 2)}${topRight}`, style);
  for (let row = y + 1; row < y + h - 1; row += 1) {
    grid.put(x, row, side, style);
    grid.put(x + 1, row, fit('', w - 2));
    grid.put(x + w - 1, row, side, style);
  }
  grid.put(x, y + h - 1, `${lowLeft}${bottom.repeat(w - 2)}${lowRight}`, style);

  grid.segments(
    x + 1,
    y,
    tidy(
      [
        {
          ...(isClosed ? { fg: Palette.muted } : titleStyle(ctx, node)),
          text: ` ${KindMarks[MarkedKinds[node.kind]].icon} ${titleOf(node)} `,
        },
      ],
      w - 3,
    ),
    w - 3,
  );
  const lines = [
    ...linesOf(ctx, node, isClosed),
    ...told.map((fork): Segment[] => [
      { fg: Palette.muted, text: `✓ ${titleOf(fork)} ${fork.summary ?? ''}` },
    ]),
  ];
  lines.slice(0, h - 2).forEach((line, index) => {
    grid.segments(x + 2, y + 1 + index, tidy(line, w - 4), w - 4);
  });
  grid.hit(x, y, w, h, { id: node.id, kind: 'agent' }, `select ${titleOf(node)}`);
};

/**
 * Draws where a connector leaves a box's edge, in the box's own color.
 */
export const drawJoint = (
  grid: Grid,
  ctx: ChartContext,
  box: Rect,
  at: { x: number; y: number },
  node: TreeNode,
  isSelected: boolean,
): void => {
  const glyphs = isSelected
    ? { above: '┻', below: '┳', right: '┣' }
    : { above: '┴', below: '┬', right: '├' };
  const side =
    at.y === box.y + box.h - 1
      ? 'below'
      : at.y === box.y
        ? 'above'
        : at.x === box.x + box.w - 1
          ? 'right'
          : null;
  if (side !== null) {
    grid.put(at.x, at.y, glyphs[side], borderOf(ctx, node));
  }
};

/**
 * Lists the finished forks of a node that the chart gives no box.
 */
export const toldBy = (
  ctx: ChartContext,
  node: TreeNode,
  placed: ReadonlySet<string>,
): TreeNode[] =>
  isQuiet(ctx.state.tree, node, ctx.display)
    ? []
    : startedBy(ctx.state.tree, node, ctx.display).forks.filter(
        fork => !placed.has(fork.id) && node.parent !== null && !waiting(ctx.state.tree, fork.id),
      );
