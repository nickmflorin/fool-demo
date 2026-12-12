import type { FrameContext } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment, Style } from './grid.ts';
import type { Lane, PullRequestRow } from '../state.ts';

import { baseName, Lanes, shownRow } from '../state.ts';

import { drawCaption, drawFooter, drawHeader, segmentsWidth } from './chrome.ts';
import { drawConfetti } from './effects.ts';
import { clip, fit, width, wrap } from './grid.ts';
import { drawProgress, nowSegments } from './progress.ts';
import { developerColor, easeInOut, mix, Palette, pulse, SpinnerFrames } from './theme.ts';

/**
 * Seconds a card takes to slide from one lane to the next.
 */
export const SlideSeconds = 0.9;
const FlashSeconds = 1.8;
const EnterSeconds = 0.7;
const Gutter = 3;

const LaneStyle: Record<Lane, { color: string; short: string; title: string }> = {
  changes: { color: Palette.amber, short: 'CHANGES', title: 'CHANGES REQUESTED' },
  ci: { color: Palette.violet, short: 'CI', title: 'CI' },
  draft: { color: Palette.muted, short: 'DRAFT', title: 'DRAFT' },
  merged: { color: Palette.green, short: 'MERGED', title: 'MERGED' },
  ready: { color: Palette.teal, short: 'READY', title: 'READY' },
  review: { color: Palette.accent, short: 'REVIEW', title: 'IN REVIEW' },
};

const CardBg = Palette.panel;

interface Placed {
  /**
   * Rows the card is drawn in: 3 wraps the title onto two lines, 2 keeps the status line, 1 shows the title alone.
   */
  lines: number;
  row: PullRequestRow;
  sliding: number;
  x: number;
  y: number;
}

interface Layout {
  bottom: number;
  laneW: number;
  laneX: (lane: Lane) => number;
  top: number;
}

const layoutOf = (cols: number, top: number, bottom: number): Layout => {
  const laneW = Math.floor((cols - 2 - Gutter * (Lanes.length - 1)) / Lanes.length);
  const left = Math.floor((cols - (laneW * Lanes.length + Gutter * (Lanes.length - 1))) / 2);
  return { bottom, laneW, laneX: lane => left + Lanes.indexOf(lane) * (laneW + Gutter), top };
};

/**
 * The pull request a change is stacked on, while that parent is still open.
 */
const parentOf = (rows: PullRequestRow[], row: PullRequestRow): PullRequestRow | undefined =>
  row.base === 'main'
    ? undefined
    : rows.find(other => other.head === row.base && !other.merged && other.number !== row.number);

const clashOf = (rows: PullRequestRow[], row: PullRequestRow): PullRequestRow | undefined =>
  row.conflict === '' || row.merged
    ? undefined
    : rows.find(
        other => other.number !== row.number && !other.merged && other.conflict === row.conflict,
      );

/**
 * The cards of one lane in reading order: the merge queue's order in Ready, merge order in Merged, each child under its parent.
 */
const laneOrder = (rows: PullRequestRow[], lane: Lane): PullRequestRow[] => {
  const inLane = rows.filter(row => row.lane === lane);
  const key = (row: PullRequestRow): number =>
    lane === 'merged'
      ? (row.mergedDisplay ?? 0)
      : lane === 'ready' && row.queuePosition !== null
        ? row.queuePosition
        : 100 + row.number;
  const sorted = [...inLane].sort((a, b) => key(a) - key(b) || a.number - b.number);
  const out: PullRequestRow[] = [];
  const place = (row: PullRequestRow): void => {
    if (out.includes(row)) {
      return;
    }
    out.push(row);
    for (const child of sorted.filter(other => parentOf(rows, other)?.number === row.number)) {
      place(child);
    }
  };
  for (const row of sorted) {
    const parent = parentOf(rows, row);
    if (parent === undefined || parent.lane !== lane) {
      place(row);
    }
  }
  for (const row of sorted) {
    place(row);
  }
  return out;
};

const placeCards = (
  ctx: FrameContext,
  layout: Layout,
  rows: PullRequestRow[],
): { hidden: Map<Lane, number>; placed: Placed[] } => {
  const placed: Placed[] = [];
  const hidden = new Map<Lane, number>();
  const room = layout.bottom - layout.top;
  for (const lane of Lanes) {
    const order = laneOrder(rows, lane);
    const n = order.length;
    const step =
      lane === 'merged' ? 1 : n * 4 - 1 <= room ? 4 : n * 3 - 1 <= room ? 3 : n * 2 <= room ? 2 : 1;
    const capacity = Math.max(1, Math.floor((room + (step >= 3 ? 1 : 0)) / step));
    const shown = n > capacity ? order.slice(0, capacity - 1) : order;
    if (n > capacity) {
      hidden.set(lane, n - shown.length);
    }
    shown.forEach((row, index) => {
      const target = layout.laneX(lane);
      const progress =
        row.laneFrom === null ? 1 : easeInOut((ctx.display - row.laneMovedDisplay) / SlideSeconds);
      const from = row.laneFrom === null ? target : layout.laneX(row.laneFrom);
      placed.push({
        lines: step === 4 ? 3 : step === 1 ? 1 : 2,
        row,
        sliding: progress < 1 ? progress : 1,
        x: Math.round(from + (target - from) * progress),
        y: layout.top + index * step,
      });
    });
  }
  return { hidden, placed };
};

const ordinal = (n: number): string =>
  `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

/**
 * The second line of a card: what is happening to the change right now, in a few plain words.
 */
const statusOf = (ctx: FrameContext, rows: PullRequestRow[], row: PullRequestRow): Segment[] => {
  const clash = clashOf(rows, row);
  if (clash !== undefined) {
    return [
      { bold: true, fg: Palette.red, text: '↯ ' },
      { fg: Palette.amber, text: `clashes with #${clash.number} in ${baseName(row.conflict)}` },
    ];
  }
  const parent = parentOf(rows, row);
  const stacked: Segment[] =
    parent === undefined ? [] : [{ bold: true, fg: Palette.accent, text: `⤴#${parent.number} ` }];
  const spinner = SpinnerFrames[Math.floor(ctx.display * 10) % SpinnerFrames.length]!;
  switch (row.lane) {
    case 'changes':
      if (row.leftOpen) {
        return [{ fg: Palette.muted, text: '⏸ left for people' }];
      }
      return [
        ...stacked,
        row.activeOp === 'address'
          ? { fg: Palette.amber, text: `${spinner} answering comments` }
          : row.unresolvedThreads > 0
            ? {
                fg: Palette.amber,
                text: `✎ ${row.unresolvedThreads} comment${row.unresolvedThreads === 1 ? '' : 's'} open`,
              }
            : { fg: Palette.amber, text: 'changes asked for' },
      ];
    case 'ci':
      if (row.checks === 'failing') {
        return [
          {
            bold: true,
            fg: Palette.red,
            text: `✗ ${row.ciReason === '' ? 'checks failed' : row.ciReason}`,
          },
        ];
      }
      return [
        ...stacked,
        row.activeOp === 'rebase'
          ? { fg: Palette.accent, text: `${spinner} rebasing` }
          : { fg: Palette.violet, text: `${spinner} tests running` },
      ];
    case 'draft':
      return [
        ...stacked,
        row.activeOp === null
          ? { fg: Palette.faint, text: 'draft' }
          : {
              fg: Palette.text,
              text: `${spinner} ${row.activeOp === 'review' ? 'self-review' : row.activeOp === 'address' ? 'fixing' : 'working'}`,
            },
      ];
    case 'merged':
      return [{ fg: Palette.green, text: '✓ shipped' }];
    case 'ready':
      return [
        ...stacked,
        { bold: true, fg: Palette.green, text: '✓ ' },
        row.queuePosition === null
          ? { fg: Palette.green, text: 'approved' }
          : { fg: Palette.text, text: `${ordinal(row.queuePosition)} in line` },
      ];
    case 'review':
      return [
        ...stacked,
        row.activeOp === 'review'
          ? { fg: Palette.violet, text: `${spinner} being reviewed` }
          : {
              fg: Palette.muted,
              text: row.review === 'approved' ? '◆ approved' : 'needs a review',
            },
      ];
    default:
      return [];
  }
};

const drawCard = (
  grid: Grid,
  ctx: FrameContext,
  rows: PullRequestRow[],
  card: Placed,
  w: number,
): void => {
  const { row, x, y } = card;
  const own = developerColor(ctx.state, row.author);
  const age = ctx.display - row.openedDisplay;
  const enter = row.laneFrom === null ? Math.min(1, Math.max(0, age / EnterSeconds)) : 1;
  const failing = row.checks === 'failing' && !row.merged;
  const flash = failing && row.ciFailedDisplay !== null ? ctx.display - row.ciFailedDisplay : 99;
  const clash = clashOf(rows, row) !== undefined;
  let bg: string = mix(Palette.background, CardBg, enter);
  if (card.sliding < 1) {
    bg = mix(CardBg, own, 0.22);
  }
  if (flash < FlashSeconds) {
    bg = mix(CardBg, Palette.fail, 0.25 + 0.45 * pulse(flash, 3.2) * (1 - flash / FlashSeconds));
  } else if (failing) {
    bg = mix(CardBg, Palette.fail, 0.16);
  } else if (clash) {
    bg = mix(CardBg, Palette.red, 0.1 + 0.12 * pulse(ctx.display, 1.6));
  }
  if (row.lane === 'merged') {
    bg = mix(Palette.background, Palette.green, 0.12);
  }
  const merging =
    row.lane === 'merged' && row.mergedDisplay !== null ? ctx.display - row.mergedDisplay : 99;
  if (merging < 1.2) {
    bg = mix(bg, Palette.green, 0.5 * (1 - merging / 1.2));
  }

  const barColor = failing ? Palette.fail : clash ? Palette.red : own;
  const cardStyle: Style = { bg };
  for (let line = 0; line < card.lines; line += 1) {
    grid.put(x, y + line, ' '.repeat(w), cardStyle);
  }
  const number = `#${row.number} `;
  const mark = row.lane === 'merged' ? '✓' : '';
  const titleRoom = Math.max(1, w - 1 - width(number) - width(mark));
  const titleColor = row.lane === 'merged' ? Palette.muted : Palette.title;
  const titleLines = card.lines === 3 ? wrap(row.title, titleRoom) : [];
  const first = titleLines.length > 0 ? titleLines[0]! : clip(row.title, titleRoom);
  const second = titleLines.length > 1 ? clip(titleLines.slice(1).join(' '), titleRoom) : '';
  grid.segments(
    x,
    y,
    [
      { bg, bold: true, fg: barColor, text: '▌' },
      { bg, bold: true, fg: Palette.green, text: mark },
      { bg, bold: true, fg: own, text: number },
      { bg, bold: card.lines === 3, fg: titleColor, text: first },
    ],
    w,
  );
  if (card.lines === 3) {
    grid.segments(
      x,
      y + 1,
      [
        { bg, bold: true, fg: barColor, text: '▌' },
        { bg, text: ' '.repeat(width(number)) },
        { bg, bold: true, fg: titleColor, text: second },
      ],
      w,
    );
  }
  if (card.lines > 1) {
    const status = statusOf(ctx, rows, row).map(part => ({ ...part, bg }));
    grid.segments(
      x,
      y + card.lines - 1,
      [{ bg, bold: true, fg: barColor, text: '▌' }, { bg, text: ' ' }, ...status],
      w,
    );
  }
};

/**
 * An orthogonal line between two cards, run through the gutter beside the right-hand one, drawn under every card.
 */
const connect = (grid: Grid, a: Placed, b: Placed, w: number, style: Style, label = ''): void => {
  if (a.x === b.x) {
    const gx = a.x + w;
    const [top, bottom] = a.y < b.y ? [a, b] : [b, a];
    grid.put(gx, top.y, label === '' ? '┐' : label, style);
    for (let y = top.y + 1; y < bottom.y; y += 1) {
      grid.put(gx, y, label === '' ? '│' : '┊', style);
    }
    grid.put(gx, bottom.y, label === '' ? '┘' : label, style);
    return;
  }
  const [left, right] = a.x < b.x ? [a, b] : [b, a];
  /* A line across a lane would run through that lane's cards and join cards it does not join; the card's own status
     already names its parent or the change it clashes with. */
  if (right.x - (left.x + w) > Gutter) {
    return;
  }
  const gx = right.x - 1;
  for (let x = left.x + w; x < gx; x += 1) {
    grid.put(x, left.y, '─', style);
  }
  if (left.y === right.y) {
    grid.put(gx, left.y, '▸', style);
    return;
  }
  grid.put(gx, left.y, left.y < right.y ? '┐' : '┘', style);
  const [top, bottom] = left.y < right.y ? [left.y, right.y] : [right.y, left.y];
  for (let y = top + 1; y < bottom; y += 1) {
    grid.put(gx, y, '│', style);
  }
  grid.put(gx, right.y, left.y < right.y ? '└' : '┌', style);
  if (label !== '') {
    grid.put(Math.floor((left.x + w + gx) / 2), left.y, label, style);
  }
};

/**
 * The merge queue as a train pulling into main: the front car lands first, and the train closes up as each one does.
 */
const drawTrain = (grid: Grid, ctx: FrameContext, y: number): void => {
  const rows = Object.values(ctx.state.pullRequests);
  const queued = rows.filter(row => row.queuePosition !== null);
  const waiting = queued
    .filter(row => !row.merged)
    .sort((a, b) => a.queuePosition! - b.queuePosition!);
  const landed = queued.filter(row => row.merged).length;
  const { cols } = ctx;
  const ruleStyle = { fg: Palette.rail };
  const title: Segment[] = [
    { text: '─ ', ...ruleStyle },
    { bold: true, fg: Palette.green, text: 'MERGE TRAIN' },
    {
      fg: Palette.muted,
      text: `  ${landed} of ${queued.length} landed · each stack lands from the bottom up, parent before child `,
    },
  ];
  grid.put(1, y, '─'.repeat(cols - 2), ruleStyle);
  grid.segments(2, y, title, cols - 4);

  const lastMerge = Math.max(
    -99,
    ...queued.filter(row => row.merged).map(row => row.mergedDisplay ?? -99),
  );
  const closing = Math.min(1, Math.max(0, (ctx.display - lastMerge) / 0.8));
  const carW = cols >= 140 ? 20 : 15;
  const station: Segment[] = [
    { bold: true, fg: Palette.green, text: '  main ' },
    { bold: true, fg: Palette.green, text: '◀' },
  ];
  let x = grid.segments(1, y + 1, station, 10);
  const rail = '━'.repeat(3);
  const offset = Math.round((1 - easeInOut(closing)) * (carW + 1));
  x = grid.put(x, y + 1, rail + '━'.repeat(offset), { fg: Palette.green });
  if (waiting.length === 0) {
    grid.put(x + 1, y + 1, landed > 0 ? 'every queued change has landed' : '', {
      bold: true,
      fg: Palette.green,
    });
    return;
  }
  waiting.forEach((row, index) => {
    if (x + carW > cols - 2) {
      return;
    }
    const own = developerColor(ctx.state, row.author);
    const front = index === 0;
    const landing = front && row.activeOp === 'land' && row.step === 'merging';
    const glow = landing ? pulse(ctx.display, 2.4) : 0;
    const bg = front ? mix(Palette.panel, Palette.green, 0.2 + 0.35 * glow) : Palette.panel;
    const parent = parentOf(rows, row);
    const coupling =
      index === 0
        ? ''
        : parent !== undefined && waiting[index - 1]?.number === parent.number
          ? '═'
          : '─';
    if (coupling !== '') {
      x = grid.put(x, y + 1, coupling, {
        bold: true,
        fg: coupling === '═' ? Palette.accent : Palette.rail,
      });
    }
    const label = ` #${row.number} ${row.title}`;
    grid.segments(
      x,
      y + 1,
      [
        { bg, bold: true, fg: own, text: '▐' },
        { bg, bold: front, fg: front ? Palette.white : Palette.text, text: fit(label, carW - 2) },
        { bg, bold: true, fg: own, text: '▌' },
      ],
      carW,
    );
    if (front) {
      grid.put(x + 1, y + 2, landing ? '⇠ landing now' : '⇠ next to land', {
        bold: landing,
        fg: Palette.green,
      });
    }
    x += carW;
  });
  const left = waiting.length - Math.max(0, Math.floor((cols - 14) / (carW + 1)));
  if (left > 0) {
    grid.put(cols - 10, y + 2, `+${left} more`, { fg: Palette.muted });
  }
};

/**
 * The board view: every pull request as a card in its lane, sliding as it moves, with stacks, collisions and the merge train.
 */
export const drawBoard = (grid: Grid, ctx: FrameContext): void => {
  const { cols, rows: height } = ctx;
  drawHeader(grid, ctx);
  drawProgress(grid, ctx, 1);
  const rows = Object.values(ctx.state.pullRequests).map(row => shownRow(row, ctx.display));
  const train = rows.some(row => row.queuePosition !== null);
  const footerY = height - 1;
  const captionY = footerY - 1;
  const trainY = train ? captionY - 3 : captionY;
  const titleY = 3;
  const layout = layoutOf(cols, titleY + 2, trainY - 1);

  const busy = nowSegments(ctx.state, cols < 140, true);
  const landing = rows.some(row => row.queuePosition !== null && !row.merged);
  const idle: Segment = landing
    ? {
        bold: true,
        fg: Palette.green,
        text: 'the agents are done: the merge train is landing their work',
      }
    : {
        fg: Palette.muted,
        text:
          rows.length > 0 && rows.every(row => row.merged)
            ? 'everything has landed'
            : 'no agent is working',
      };
  const now = busy.length > 0 ? nowSegments(ctx.state, cols < 140) : [idle];
  const nowLabel: Segment[] = [{ bold: true, fg: Palette.muted, text: 'RIGHT NOW  ' }, ...now];
  grid.segments(Math.max(2, cols - segmentsWidth(nowLabel) - 1), 2, nowLabel, cols - 2);

  for (const lane of Lanes) {
    const x = layout.laneX(lane);
    const style = LaneStyle[lane];
    const count = rows.filter(row => row.lane === lane).length;
    const name = width(style.title) + 4 <= layout.laneW ? style.title : style.short;
    const arrived = rows.some(
      row => row.lane === lane && ctx.display - row.laneMovedDisplay < 0.6 && row.laneFrom !== null,
    );
    grid.segments(
      x,
      titleY,
      [
        { bold: true, fg: arrived ? Palette.white : style.color, text: name },
        { bold: true, fg: count > 0 ? Palette.text : Palette.faint, text: ` ${count}` },
      ],
      layout.laneW,
    );
    grid.put(x, titleY + 1, '━'.repeat(layout.laneW), {
      fg: mix(Palette.background, style.color, count > 0 ? 0.85 : 0.35),
    });
    if (count === 0) {
      grid.put(x, layout.top, fit('·', layout.laneW), { fg: Palette.faint });
    }
  }

  const { hidden, placed } = placeCards(ctx, layout, rows);
  const at = new Map(placed.map(card => [card.row.number, card]));
  const area: Rect = {
    h: layout.bottom - layout.top,
    w: cols - layout.laneX('ready'),
    x: layout.laneX('ready'),
    y: layout.top,
  };
  for (const card of placed) {
    if (card.row.lane !== 'merged' || card.row.mergedDisplay === null) {
      continue;
    }
    drawConfetti(
      grid,
      area,
      card.x + Math.floor(layout.laneW / 2),
      card.y,
      card.row.number * 7919,
      ctx.display - card.row.mergedDisplay - SlideSeconds * 0.6,
      22,
    );
  }
  for (const card of placed) {
    const parent = parentOf(rows, card.row);
    const target = parent === undefined ? undefined : at.get(parent.number);
    if (target !== undefined) {
      connect(grid, card, target, layout.laneW, {
        fg: mix(Palette.background, Palette.accent, 0.75),
      });
    }
  }
  const pairs = new Set<string>();
  for (const card of placed) {
    const clash = clashOf(rows, card.row);
    const other = clash === undefined ? undefined : at.get(clash.number);
    if (other === undefined) {
      continue;
    }
    const key = [card.row.number, other.row.number].sort().join(':');
    if (pairs.has(key)) {
      continue;
    }
    pairs.add(key);
    const style = {
      bold: true,
      fg: mix(Palette.red, Palette.white, 0.4 * pulse(ctx.display, 2.5)),
    };
    connect(grid, card, other, layout.laneW, style, '↯');
  }
  for (const card of placed) {
    if (card.sliding >= 1) {
      continue;
    }
    const from = layout.laneX(card.row.laneFrom ?? card.row.lane);
    const [a, b] = from < card.x ? [from, card.x] : [card.x + layout.laneW, from + layout.laneW];
    const color = developerColor(ctx.state, card.row.author);
    for (let x = a; x < b; x += 1) {
      const fade = Math.abs(x - card.x) / Math.max(1, Math.abs(b - a));
      grid.put(x, card.y + 1, '━', { fg: mix(color, Palette.background, 0.25 + fade * 0.7) });
    }
  }
  for (const card of [...placed].sort((a, b) => Number(a.sliding < 1) - Number(b.sliding < 1))) {
    drawCard(grid, ctx, rows, card, layout.laneW);
  }
  for (const [lane, count] of hidden) {
    grid.put(layout.laneX(lane), layout.bottom - 1, fit(`+${count} more`, layout.laneW), {
      bold: true,
      fg: Palette.muted,
    });
  }
  if (rows.length === 0) {
    grid.put(layout.laneX('review'), layout.top + 1, 'No pull request is open yet', {
      fg: Palette.faint,
    });
  }
  if (train) {
    drawTrain(grid, ctx, trainY);
  }
  drawCaption(grid, ctx, captionY, 1);
  drawFooter(grid, ctx);
};
