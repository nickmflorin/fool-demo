import { aheadOf, type StoryFlow, type StoryLane } from '../story.ts';
import type { FrameContext } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment } from './grid.ts';
import { developerColor, Palette, SpinnerFrames } from './theme.ts';

/**
 * Defines the narrowest a lane is drawn as a column of its own; narrower, the lanes stack as bands.
 */
const LaneColumn = 34;

type Line = { indent: number; parts: Segment[]; priority: number };

const spinner = (display: number): string =>
  SpinnerFrames[Math.floor(display * 10) % SpinnerFrames.length]!;

const isOpen = (flow: StoryFlow): boolean =>
  !flow.merged && !flow.leftOpen && flow.steps.length > 0;

/**
 * The one line a finished or waiting change folds to.
 */
const foldedLine = (flow: StoryFlow, display: number): Line => {
  const name = `#${flow.pullRequest ?? flow.issue ?? '?'} ${flow.title}`;
  if (flow.merged) {
    return {
      indent: 0,
      parts: [
        { bold: true, fg: Palette.green, text: '✓ ' },
        { fg: Palette.text, text: name },
        { fg: Palette.muted, text: ' · merged' },
      ],
      priority: 2,
    };
  }
  if (flow.leftOpen) {
    return {
      indent: 0,
      parts: [
        { bold: true, fg: Palette.amber, text: '◆ ' },
        { fg: Palette.text, text: name },
        { fg: Palette.muted, text: ' · left for a person' },
      ],
      priority: 2,
    };
  }
  const now = flow.steps[flow.steps.length - 1];
  return {
    indent: 0,
    parts: [
      { bold: true, fg: Palette.amber, text: `${spinner(display)} ` },
      { fg: Palette.text, text: name },
      { fg: Palette.muted, text: now === undefined ? '' : ` · ${now.text.toLowerCase()}` },
    ],
    priority: 1,
  };
};

/**
 * The lines of the change under way: its name, every step with its mark, the detail under a step, and what is ahead.
 * Priority decides what gives way when the lane is short: 0 never, 3 first.
 */
const openLines = (flow: StoryFlow, display: number): Line[] => {
  const lines: Line[] = [
    {
      indent: 0,
      parts: [
        {
          bold: true,
          fg: Palette.text,
          text: `#${flow.pullRequest ?? flow.issue ?? '?'} ${flow.title}`,
        },
      ],
      priority: 0,
    },
  ];
  const last = flow.steps.length - 1;
  flow.steps.forEach((step, index) => {
    const mark: Segment =
      step.mark === 'done'
        ? { bold: true, fg: Palette.green, text: '✓ ' }
        : step.mark === 'failed'
          ? { bold: true, fg: Palette.red, text: '✗ ' }
          : { bold: true, fg: Palette.amber, text: `▶ ${spinner(display)} ` };
    const text: Segment = {
      bold: step.mark !== 'done',
      fg: step.mark === 'failed' ? Palette.red : step.mark === 'now' ? Palette.amber : Palette.text,
      text: step.text,
    };
    lines.push({ indent: 1, parts: [mark, text], priority: index === last ? 0 : 2 });
    if (step.detail !== null) {
      lines.push({
        indent: 3,
        parts: [{ fg: Palette.muted, text: step.detail }],
        priority: index === last ? 1 : 3,
      });
    }
  });
  aheadOf(flow).forEach(step =>
    lines.push({ indent: 1, parts: [{ fg: Palette.muted, text: `· ${step.text}` }], priority: 2 }),
  );
  return lines;
};

/**
 * The lines that fit a lane of `room` rows: the least needed give way first, and earlier steps that gave way are
 * counted on one line where they were.
 */
const fit = (lines: Line[], room: number): Line[] => {
  let kept = lines.map((line, index) => ({ index, line }));
  for (const priority of [3, 2, 1]) {
    if (kept.length <= room) {
      break;
    }
    const over = kept.length - room;
    const drop = new Set(
      kept
        .filter(entry => entry.line.priority === priority)
        .slice(0, over)
        .map(entry => entry.index),
    );
    kept = kept.filter(entry => !drop.has(entry.index));
  }
  return kept.slice(0, Math.max(0, room)).map(entry => entry.line);
};

/**
 * The lines a lane tells, before any give way: the change under way step by step, then the others under way, then the
 * finished ones.
 */
const laneLines = (
  ctx: FrameContext,
  lane: StoryLane,
  room = 0,
): { finished: StoryFlow[]; lines: Line[]; open: StoryFlow[] } => {
  const open = lane.flows.filter(isOpen).sort((a, b) => b.since - a.since);
  const finished = lane.flows.filter(flow => !isOpen(flow) && flow.steps.length > 0);
  // The newest change under way is told step by step; the others are too, newest first, while the lane has room.
  const folded = [...finished].reverse().map(flow => foldedLine(flow, ctx.display));
  const lines: Line[] = [];
  open.forEach((flow, index) => {
    const told = openLines(flow, ctx.display);
    const after = open.length - index - 1 + folded.length;
    if (index === 0) {
      lines.push(...told);
    } else if (lines.length + 1 + told.length + after <= room) {
      lines.push({ indent: 0, parts: [], priority: 0 }, ...told);
    } else {
      lines.push(foldedLine(flow, ctx.display));
    }
  });
  if (open.length === 0) {
    lines.push({
      indent: 1,
      parts: [{ fg: Palette.muted, text: 'Nothing under way' }],
      priority: 0,
    });
  }
  lines.push(...folded);
  return { finished, lines, open };
};

/**
 * Each band's rows: an even share, or fewer where a lane needs fewer, with the rows left over going to the lanes that
 * need more, in order.
 */
const bandHeights = (needs: number[], h: number): number[] => {
  const share = Math.floor(h / needs.length);
  const heights = needs.map(need => Math.min(need, share));
  let spare = h - heights.reduce((sum, height) => sum + height, 0);
  needs.forEach((need, index) => {
    const more = Math.min(spare, need - heights[index]!);
    heights[index]! += more;
    spare -= more;
  });
  heights[heights.length - 1]! += spare;
  return heights;
};

/**
 * Renders one developer's lane: a header with their mark, the change under way told step by step, the other changes
 * under way on a line each, and the finished ones folded.
 */
const drawLane = (grid: Grid, ctx: FrameContext, lane: StoryLane, rect: Rect): void => {
  const color = developerColor(ctx.state, lane.login);
  const { finished, lines, open } = laneLines(ctx, lane, rect.h - 1);
  grid.segments(
    rect.x,
    rect.y,
    [
      { fg: color, text: '■ ' },
      { bold: true, fg: Palette.title, text: lane.name.toUpperCase() },
      {
        fg: Palette.muted,
        text: `  ${open.length} under way · ${finished.filter(flow => flow.merged).length} merged`,
      },
    ],
    rect.w,
  );
  fit(lines, rect.h - 1).forEach((line, index) =>
    grid.segments(rect.x + line.indent, rect.y + 1 + index, line.parts, rect.w - line.indent),
  );
};

/**
 * Renders the story: each developer's work as plain-English steps, one lane each, as columns where the panel is wide
 * enough and as bands one above the other where it is not.
 */
export const drawStory = (grid: Grid, ctx: FrameContext, rect: Rect): void => {
  grid.segments(
    rect.x,
    rect.y,
    [
      { bold: true, fg: Palette.green, text: '✓' },
      { fg: Palette.muted, text: ' done  ' },
      { bold: true, fg: Palette.amber, text: '▶' },
      { fg: Palette.muted, text: ' now  ' },
      { fg: Palette.muted, text: '· next' },
    ],
    rect.w,
  );
  const lanes = ctx.state.story.lanes;
  if (lanes.length === 0) {
    grid.put(rect.x, rect.y + 2, 'Waiting for the run to start', { fg: Palette.muted });
    return;
  }
  const top = rect.y + 2;
  const h = rect.h - 2;
  if (rect.w >= lanes.length * LaneColumn) {
    const w = Math.floor(rect.w / lanes.length);
    lanes.forEach((lane, index) =>
      drawLane(grid, ctx, lane, { h, w: w - 2, x: rect.x + index * w, y: top }),
    );
    return;
  }
  // A band holds its header, its lines and a blank row under them.
  const heights = bandHeights(
    lanes.map(lane => laneLines(ctx, lane).lines.length + 2),
    h,
  );
  let y = top;
  lanes.forEach((lane, index) => {
    const height = heights[index]!;
    if (height >= 2) {
      drawLane(grid, ctx, lane, { h: height - 1, w: rect.w, x: rect.x, y });
    }
    y += height;
  });
};
