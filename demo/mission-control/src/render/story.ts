import { aheadOf, type StoryFlow, type StoryLane, type StoryStep } from '../story.ts';
import type { FrameContext } from './context.ts';
import type { Rect } from './effects.ts';
import { type Grid, type Segment, width } from './grid.ts';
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

const nameOf = (flow: StoryFlow): string =>
  `#${flow.pullRequest ?? flow.issue ?? '?'} ${flow.title}`;

/**
 * The one line a finished or waiting change folds to. Its stage gives way before its name is cut.
 */
const foldedLine = (flow: StoryFlow, display: number, w: number): Line => {
  const name = nameOf(flow);
  const now = flow.steps[flow.steps.length - 1];
  const [mark, color, stage, priority] = flow.merged
    ? ['✓ ', Palette.green, ' · merged', 2]
    : flow.leftOpen
      ? ['◆ ', Palette.amber, ' · left for a person', 2]
      : [
          `${spinner(display)} `,
          Palette.amber,
          now === undefined ? '' : ` · ${now.text.toLowerCase()}`,
          1,
        ];
  const room = w - width(mark);
  return {
    indent: 0,
    parts: [
      { bold: true, fg: color, text: mark },
      { fg: Palette.text, text: name },
      ...(width(name) + width(stage) <= room ? [{ fg: Palette.muted, text: stage }] : []),
    ],
    priority,
  };
};

/**
 * Defines the few words each milestone folds to on the summary line of a short lane.
 */
const shortOf = (step: StoryStep, flow: StoryFlow): string => {
  switch (step.key) {
    case 'pickup':
      return 'picked up';
    case 'code':
      return 'wrote the code';
    case 'checks':
      return `${flow.caught} ${flow.caught === 1 ? 'problem' : 'problems'} fixed`;
    case 'open':
      return flow.pullRequest === null ? 'opened' : `opened #${flow.pullRequest}`;
    case 'review':
      return step.text === 'Reviewer asks for changes' ? 'changes asked' : 'reviewed';
    case 'rereview':
      return 'approved';
    case 'changes':
      return 'made the changes';
    case 'ci':
      return step.text.includes('fail') ? 'tests fixed' : 'tests passed';
    case 'rebase':
      return 'caught up';
    case 'land':
      return 'queued';
    default:
      return step.text.toLowerCase();
  }
};

/**
 * The title on its own line, wrapped once where it is long.
 */
const titleLines = (flow: StoryFlow, w: number): Line[] =>
  wrapOnce(nameOf(flow), w).map(text => ({
    indent: 0,
    parts: [{ bold: true, fg: Palette.text, text }],
    priority: 0,
  }));

const wrapOnce = (text: string, w: number): string[] => {
  if (width(text) <= w) {
    return [text];
  }
  const cut = text.lastIndexOf(' ', w);
  return cut <= 0 ? [text] : [text.slice(0, cut), text.slice(cut + 1)];
};

/**
 * The lines of the change under way: its name, every step with its mark, the detail under a step, and what is ahead.
 * Compact, the finished steps before the last two fold into one summary line, so a short lane still tells the whole
 * story. Priority decides what gives way after that: 0 never, 3 first.
 */
const openLines = (flow: StoryFlow, display: number, w: number, compact: boolean): Line[] => {
  const lines = titleLines(flow, w);
  const foldUpTo = compact ? flow.steps.length - 2 : 0;
  const early = flow.steps.slice(0, Math.max(0, foldUpTo)).filter(step => step.mark === 'done');
  if (early.length > 1) {
    // The summary wraps between its parts, never inside one.
    const rows: string[] = [];
    for (const part of early.map(step => shortOf(step, flow))) {
      const last = rows[rows.length - 1];
      if (last !== undefined && width(last) + 3 + width(part) <= w - 3) {
        rows[rows.length - 1] = `${last} · ${part}`;
      } else {
        rows.push(part);
      }
    }
    rows.forEach((text, index) =>
      lines.push({
        indent: index === 0 ? 1 : 3,
        parts: [
          ...(index === 0 ? [{ bold: true, fg: Palette.green, text: '✓ ' }] : []),
          { fg: Palette.text, text },
        ],
        priority: 0,
      }),
    );
  }
  const last = flow.steps.length - 1;
  flow.steps.forEach((step, index) => {
    if (early.length > 1 && early.includes(step)) {
      return;
    }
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
  w: number,
  room = Number.POSITIVE_INFINITY,
): { finished: StoryFlow[]; lines: Line[]; open: StoryFlow[] } => {
  const open = lane.flows.filter(isOpen).sort((a, b) => b.since - a.since);
  const finished = lane.flows.filter(flow => !isOpen(flow) && flow.steps.length > 0);
  // The newest change under way is told step by step, compact where the lane is short; the others are told too,
  // newest first, while the lane has room, and fold to a line each once it has not.
  const folded = [...finished].reverse().map(flow => foldedLine(flow, ctx.display, w));
  const lines: Line[] = [];
  open.forEach((flow, index) => {
    const after = open.length - index - 1 + folded.length;
    const full = openLines(flow, ctx.display, w, false);
    if (index === 0) {
      lines.push(...(full.length + after <= room ? full : openLines(flow, ctx.display, w, true)));
    } else if (lines.length + 1 + full.length + after <= room) {
      lines.push({ indent: 0, parts: [], priority: 0 }, ...full);
    } else {
      lines.push(foldedLine(flow, ctx.display, w));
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
  const { finished, lines, open } = laneLines(ctx, lane, rect.w, rect.h - 1);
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
    lanes.map(lane => laneLines(ctx, lane, rect.w).lines.length + 2),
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
