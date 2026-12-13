import type { FrameContext } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment } from './grid.ts';
import type { StoryFlow, StoryKey, StoryLane, StoryMark, StoryStep } from '../story.ts';

import { nodeAt } from '../flow.ts';
import { planOf } from '../live-events.ts';
import { lookup } from '../lookup.ts';
import { developerTotals, isSettled } from '../outcome.ts';
import { aheadOf, isUnderWay } from '../story.ts';
import { plainTitle, plural } from '../words.ts';

import { isOpen as isDeskOpen } from './context.ts';
import { clip, width, wrap } from './grid.ts';
import { developerColor, developerName, Palette, SpinnerFrames } from './theme.ts';

/**
 * Defines the narrowest a lane is drawn as a column of its own; narrower, the lanes stack as bands.
 */
const LaneColumn = 23;

/**
 * Defines one line of a lane. Priority decides what gives way when the lane is short, 0 never and 3
 * first; `anchor` marks the step under way, whose neighbors give way last; `detail` marks a grey
 * line under a step, which may vanish unmarked.
 */
type Line = {
  anchor?: boolean;
  detail?: boolean;
  indent: number;
  parts: Segment[];
  priority: number;
  whole?: Line[];
};

const spinner = (display: number): string =>
  SpinnerFrames[Math.floor(display * 10) % SpinnerFrames.length];

const isOpen = (flow: StoryFlow): boolean =>
  !flow.merged && !flow.leftOpen && flow.steps.length > 0;

/**
 * Returns a change's number and name: its pull request's once it has one, as every other panel
 * names it, and the issue's until then.
 */
const nameOf = (ctx: FrameContext, flow: StoryFlow): string => {
  const row = flow.pullRequest === null ? null : lookup(ctx.state.pullRequests, flow.pullRequest);
  return `#${flow.pullRequest ?? flow.issue ?? '?'} ${plainTitle(row?.title ?? flow.title)}`;
};

/**
 * Finds the step a change is at: the one under way, the latest where two are, else the last one
 * told.
 */
const currentStep = (flow: StoryFlow): StoryStep | undefined =>
  flow.steps.findLast(isUnderWay) ?? flow.steps.at(-1);

/**
 * Tells whether a milestone is work, rather than a wait for a person.
 */
const isWork = (key: StoryKey): boolean => {
  switch (key) {
    case 'changes':
    case 'checks':
    case 'ci':
    case 'code':
    case 'merged':
    case 'open':
    case 'pickup':
    case 'rebase':
    case 'review':
    case 'reviewAgain':
      return true;
    case 'land':
    case 'left':
      return false;
  }
};

const isOver = (mark: StoryMark): boolean => {
  switch (mark) {
    case 'done':
      return true;
    case 'failed':
    case 'now':
      return false;
  }
};

/**
 * Returns what a change is waiting for a person to say, or null while it moves.
 */
const waitsFor = (ctx: FrameContext, flow: StoryFlow): null | string => {
  const agent = ctx.state.agents.find(
    ({ finished, issue, pullRequest }) =>
      finished === null &&
      (flow.pullRequest === null ? issue === flow.issue : pullRequest === flow.pullRequest),
  );
  const told = agent === undefined ? null : (nodeAt(ctx.state.tree, agent.id)?.detail ?? null);
  if (told?.startsWith('waits for') === true) {
    return told;
  }
  // A question about a change waits for its answer only while no agent is at work on it.
  const question =
    agent === undefined
      ? ctx.asked?.find(({ pullRequest }) => pullRequest === flow.pullRequest)
      : undefined;
  return question === undefined
    ? null
    : `waits for ${developerName(ctx.state, question.developer)} to answer`;
};

/**
 * Returns the mark a step opens on, whose color its words take where it is not done.
 */
const stepMark = (step: StoryStep, display: number, isHeld: boolean): Segment => {
  switch (step.mark) {
    case 'done':
      return { bold: true, fg: Palette.green, text: '✓ ' };
    case 'failed':
      return { bold: true, fg: Palette.red, text: '✗ ' };
    case 'now':
      return {
        bold: true,
        fg: Palette.amber,
        // Waiting to merge is nobody's work, so nothing turns.
        text: isWork(step.key) ? (isHeld ? '⏸ ' : `▶ ${spinner(display)} `) : '▶ ',
      };
  }
};

/**
 * Tells whether something is being done on a change, rather than it waiting for its next step or
 * for a person to merge it.
 */
const isMoving = (flow: StoryFlow): boolean =>
  flow.steps.some(step => isUnderWay(step) && isWork(step.key));

/**
 * The one line a finished or waiting change folds to. Its stage gives way before its name is cut.
 */
const foldedLine = (ctx: FrameContext, flow: StoryFlow, w: number): Line => {
  const name = nameOf(ctx, flow);
  const now = currentStep(flow);
  const [mark, color, stage, priority] = flow.merged
    ? ['✓ ', Palette.green, '', 2]
    : flow.leftOpen
      ? ['⏸ ', Palette.amber, ' · waits for a person', 2]
      : [
          waitsFor(ctx, flow) === null
            ? isMoving(flow)
              ? `${spinner(ctx.display)} `
              : '· '
            : '⏸ ',
          Palette.amber,
          now === undefined ? '' : ` · ${now.text.toLowerCase()}`,
          2,
        ];
  const room = w - width(mark);
  const names = wrap(name, room);
  return {
    indent: 0,
    parts: [
      { bold: true, fg: color, text: mark },
      { fg: Palette.text, text: name },
      ...(width(name) + width(stage) <= room ? [{ fg: Palette.muted, text: stage }] : []),
    ],
    priority,
    ...(names.length > 1
      ? {
          whole: names.map((text, index) => ({
            indent: index === 0 ? 0 : width(mark),
            parts: [
              ...(index === 0 ? [{ bold: true, fg: color, text: mark }] : []),
              { fg: Palette.text, text },
            ],
            priority: index === 0 ? priority : 3,
          })),
        }
      : {}),
  };
};

/**
 * The title on its own line, wrapped once where it is long.
 */
const titleLines = (ctx: FrameContext, flow: StoryFlow, w: number): Line[] =>
  wrapOnce(nameOf(ctx, flow), w).map((text, index) => ({
    /* The wrapped half of a title gives way before any step, and quietly, as the end of a line it
       continues. */
    detail: index > 0,
    indent: 0,
    parts: [{ bold: true, fg: Palette.text, text }],
    priority: index === 0 ? 0 : 1,
  }));

const wrapOnce = (text: string, w: number): string[] => {
  if (width(text) <= w) {
    return [text];
  }
  const cut = text.lastIndexOf(' ', w);
  return cut <= 0 ? [text] : [text.slice(0, cut), text.slice(cut + 1)];
};

/**
 * Returns the lines of the change under way: its name, every step with its mark, the detail under a
 * step, and what is ahead. Compact, the finished steps before the last two fold into one summary
 * line, so a short lane still tells the whole story. Priority decides what gives way after that: 0
 * never, 3 first.
 */
const openLines = (ctx: FrameContext, flow: StoryFlow, w: number, compact: boolean): Line[] => {
  const waits = waitsFor(ctx, flow);
  const lines = titleLines(ctx, flow, w);
  const foldUpTo = compact ? flow.steps.length - 2 : 0;
  const early = flow.steps.slice(0, Math.max(0, foldUpTo)).filter(step => isOver(step.mark));
  if (early.length > 1) {
    lines.push({
      indent: 1,
      parts: [
        { bold: true, fg: Palette.green, text: '✓ ' },
        { fg: Palette.text, text: `${plural(early.length, 'earlier step')} done` },
      ],
      priority: 0,
    });
  }
  const last = flow.steps.findIndex(step => step === currentStep(flow));
  flow.steps.forEach((step, index) => {
    if (early.length > 1 && early.includes(step)) {
      return;
    }
    const mark = stepMark(step, ctx.display, waits !== null);
    const isDone = isOver(step.mark);
    const detail = isDone ? step.detail : (waits ?? step.detail);
    const style = { bold: !isDone, fg: isDone ? Palette.text : mark.fg };
    const [first = '', ...rest] = wrapOnce(step.text, w - 1 - width(mark.text));
    lines.push({
      anchor: index === last,
      indent: 1,
      parts: [mark, { ...style, text: first }],
      priority: index === last || isUnderWay(step) ? 0 : 2,
    });
    rest.forEach(text =>
      lines.push({
        detail: true,
        indent: 1 + width(mark.text),
        parts: [{ ...style, text }],
        priority: index === last ? 1 : 2,
      }),
    );
    // A detail too long for the lane is left out rather than cut, unless a person has to act on it.
    const told = detail === null ? [] : detail === waits ? wrapOnce(detail, w - 3) : [detail];
    told
      .filter(text => width(text) <= w - 3)
      .forEach(text =>
        lines.push({
          detail: true,
          indent: 3,
          parts: [{ fg: Palette.muted, text }],
          priority: index === last ? 1 : 3,
        }),
      );
  });
  aheadOf(flow).forEach(step =>
    lines.push({ indent: 1, parts: [{ fg: Palette.muted, text: `· ${step.text}` }], priority: 2 }),
  );
  return lines;
};

/**
 * Returns the lines that fit a lane of `room` rows. The least needed give way first, and of those
 * the farthest from the step under way, so its neighbors stay; every run of steps that gave way
 * leaves a "… N more" line where it was, so the story never skips silently.
 */
const fit = (lines: Line[], room: number): Line[] => {
  const anchor = Math.max(
    0,
    lines.findIndex(line => line.anchor === true),
  );
  const kept = lines.map(() => true);
  const layout = (): Line[] => {
    const out: Line[] = [];
    let hidden: Line[] = [];
    // One line that gave way is shown after all: its "… 1 more" would take the same row.
    const flush = (indent: number): void => {
      if (hidden.length === 1) {
        out.push(hidden[0]);
      } else if (hidden.length > 1) {
        out.push({
          indent,
          parts: [{ fg: Palette.muted, text: `… ${hidden.length} more` }],
          priority: 0,
        });
      }
      hidden = [];
    };
    lines.forEach((line, index) => {
      if (kept[index]) {
        flush(line.indent);
        out.push(line);
      } else if (line.detail !== true) {
        hidden.push(line);
      }
    });
    flush(1);
    return out;
  };
  const order = lines
    .map((line, index) => ({ index, line }))
    .filter(entry => entry.line.priority > 0)
    .sort(
      (a, b) =>
        b.line.priority - a.line.priority ||
        Math.abs(b.index - anchor) - Math.abs(a.index - anchor),
    );
  for (const { index } of order) {
    if (layout().length <= room) {
      break;
    }
    kept[index] = false;
  }
  /* Past every line that may give way, the lines before the step under way go first, so it is
     never the one cut. */
  let out = layout();
  while (out.length > room && out.findIndex(line => line.anchor === true) > 0) {
    out = [out[0], ...out.slice(2)];
  }
  return out.slice(0, Math.max(0, room));
};

/**
 * Defines the rows a developer's totals take.
 */
const TotalRows = 8;

/**
 * Returns what a developer's agents did over the whole run, a count to a line, for a lane with
 * nothing left to tell.
 */
const totalLines = (ctx: FrameContext, lane: StoryLane, w: number): Line[] => {
  const totals = developerTotals(ctx.state, lane.login);
  const rows: readonly (readonly [label: string, count: number])[] = [
    ['PRs merged', totals.merged],
    ['reviews given', totals.reviews],
    ['problems fixed', totals.problems],
    ['comments fixed', totals.fixed],
    ['declined', totals.declined],
    ['CI failures fixed', totals.ciFixed],
  ];
  return [
    { indent: 0, parts: [], priority: 1 },
    { indent: 0, parts: [{ bold: true, fg: Palette.title, text: 'IN ALL' }], priority: 1 },
    ...rows.map(
      ([label, count], index): Line => ({
        indent: 0,
        parts: [
          { fg: Palette.muted, text: label.padEnd(Math.min(19, w - 3)) },
          { bold: count > 0, fg: count > 0 ? Palette.text : Palette.faint, text: String(count) },
        ],
        priority: index < 2 ? 1 : 2,
      }),
    ),
  ];
};

/**
 * Returns the last row shown of a wrapped name, with the rows that did not fit run on into its cut.
 */
const restOf = (rows: readonly Line[], w: number): Segment[] =>
  rows.length === 1
    ? rows.flatMap(row => row.parts)
    : [
        {
          fg: Palette.text,
          text: clip(
            rows.flatMap(row => row.parts.map(part => part.text)).join(' '),
            w - (rows.at(0)?.indent ?? 0),
          ),
        },
      ];

/**
 * Builds what a lane without a change under way says: the plan its developer has, or nothing.
 */
const idleParts = (ctx: FrameContext, login: string): Segment[] => {
  const plan = planOf(ctx.state, login);
  if (
    plan === null ||
    Object.values(ctx.state.pullRequests).some(
      ({ issue, merged }) => merged && issue === plan.issue,
    )
  ) {
    return [{ fg: Palette.muted, text: 'Nothing to do now' }];
  }
  return plan.isEnded
    ? [{ bold: true, fg: Palette.amber, text: `⏸ The plan for #${plan.issue} is ready` }]
    : [
        {
          bold: true,
          fg: Palette.amber,
          text: `▶ ${spinner(ctx.display)} Plans issue #${plan.issue}`,
        },
      ];
};

/**
 * Returns the lines a lane tells, before any give way: the change under way step by step, then the
 * others under way, then the finished ones.
 */
const laneLines = (
  ctx: FrameContext,
  lane: StoryLane,
  w: number,
  room = Number.POSITIVE_INFINITY,
): { finished: StoryFlow[]; lines: Line[]; open: StoryFlow[] } => {
  const open = lane.flows.filter(isOpen).sort((a, b) => b.since - a.since);
  const finished = lane.flows.filter(flow => !isOpen(flow) && flow.steps.length > 0);
  /* The newest change under way is told step by step, compact where the lane is short; the others
     are told too, newest first, while the lane has room, and fold to a line each once it has
     not. */
  const folded = [...finished].reverse().map(flow => foldedLine(ctx, flow, w));
  // Opened over the screen, the lane has the rows to tell the finished changes step by step too.
  const isWhole = isDeskOpen(ctx.desk);
  const lines: Line[] = [];
  open.forEach((flow, index) => {
    const after = open.length - index - 1 + folded.length;
    const full = openLines(ctx, flow, w, false);
    if (index === 0) {
      lines.push(...(full.length + after <= room ? full : openLines(ctx, flow, w, true)));
    } else if (lines.length + 1 + full.length + after <= room) {
      lines.push({ indent: 0, parts: [], priority: 0 }, ...full);
    } else {
      lines.push(foldedLine(ctx, flow, w));
    }
  });
  if (open.length === 0 && !isSettled(ctx.state)) {
    lines.push({
      indent: 1,
      parts: idleParts(ctx, lane.login),
      priority: 0,
    });
  }
  [...finished].reverse().forEach((flow, index) => {
    const full = isWhole ? openLines(ctx, flow, w, false) : [];
    const after = finished.length - index - 1;
    if (isWhole && lines.length + 1 + full.length + after + TotalRows <= room) {
      lines.push({ indent: 0, parts: [], priority: 0 }, ...full);
    } else {
      lines.push(...folded.slice(index, index + 1));
    }
  });
  if (isSettled(ctx.state)) {
    lines.push(...totalLines(ctx, lane, w));
  }
  // Names cut to one row are wrapped instead, from the top, for as many rows as the lane can spare.
  let spare = room - lines.length;
  const whole = lines.flatMap(line => {
    const rows = line.whole ?? [];
    const shown = rows.slice(0, spare + 1);
    if (shown.length < 2) {
      return [line];
    }
    spare -= shown.length - 1;
    return shown.map((row, index) =>
      index === shown.length - 1 ? { ...row, parts: restOf(rows.slice(index), w) } : row,
    );
  });
  return { finished, lines: whole, open };
};

/**
 * Returns each band's rows: an even share, or fewer where a lane needs fewer, with the rows left
 * over going to the lanes that need more, in order.
 */
const bandHeights = (needs: number[], h: number): number[] => {
  const share = Math.floor(h / needs.length);
  const heights = needs.map(need => Math.min(need, share));
  let spare = h - heights.reduce((sum, height) => sum + height, 0);
  needs.forEach((need, index) => {
    const more = Math.min(spare, need - heights[index]);
    heights[index] += more;
    spare -= more;
  });
  heights[heights.length - 1] += spare;
  return heights;
};

/**
 * Renders one developer's lane: a header with their mark, the change under way told step by step,
 * the other changes under way on a line each, and the finished ones folded.
 */
const drawLane = (grid: Grid, ctx: FrameContext, lane: StoryLane, rect: Rect): void => {
  const color = developerColor(ctx.state, lane.login);
  const { lines, open } = laneLines(ctx, lane, rect.w, rect.h - 1);
  /* Counted from the pull requests, so the ones open before the run began count too, with the
     issues being worked on that have none yet. */
  const own = Object.values(ctx.state.pullRequests).filter(row => row.author === lane.login);
  const merged = own.filter(row => row.merged).length;
  const opened = own.length - merged + open.filter(flow => flow.pullRequest === null).length;
  grid.segments(
    rect.x,
    rect.y,
    [
      { fg: color, text: '■ ' },
      { bold: true, fg: Palette.title, text: lane.name.toUpperCase() },
      {
        fg: Palette.muted,
        text: ` ${opened} open ${merged} ✓`,
      },
    ],
    rect.w,
  );
  fit(lines, rect.h - 1).forEach((line, index) =>
    grid.segments(rect.x + line.indent, rect.y + 1 + index, line.parts, rect.w - line.indent),
  );
};

/**
 * Draws one change's story step by step, and returns the rows it took, none where the change has
 * no story yet.
 */
export const drawFlowStory = (
  grid: Grid,
  ctx: FrameContext,
  rect: Rect,
  pullRequest: number,
): number => {
  const flow = ctx.state.story.lanes
    .flatMap(lane => lane.flows)
    .find(other => other.pullRequest === pullRequest);
  if (flow === undefined || rect.h < 3) {
    return 0;
  }
  // Its name is already over it, so only its steps are told.
  const named = titleLines(ctx, flow, rect.w).length;
  const lines = fit(openLines(ctx, flow, rect.w, false).slice(named), rect.h - 1);
  grid.put(rect.x, rect.y, 'THE STORY SO FAR', { bold: true, fg: Palette.title });
  lines.forEach((line, index) =>
    grid.segments(rect.x + line.indent, rect.y + 1 + index, line.parts, rect.w - line.indent),
  );
  return lines.length + 1;
};

/**
 * Renders the story: each developer's work as plain-English steps, one lane each, as columns where
 * the panel is wide enough and as bands one above the other where it is not.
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
  /* As many columns as the width holds, each a stack of bands, so four developers on a wide panel
     are two columns of two rather than four short bands. */
  const columns = Math.max(1, Math.min(lanes.length, Math.floor(rect.w / LaneColumn)));
  const perColumn = Math.ceil(lanes.length / columns);
  const w = Math.floor(rect.w / columns);
  for (let column = 0; column < columns; column += 1) {
    const group = lanes.slice(column * perColumn, (column + 1) * perColumn);
    if (group.length > 0) {
      drawBands(grid, ctx, group, {
        h: rect.h - 2,
        w: columns === 1 ? rect.w : w - 2,
        x: rect.x + column * w,
        y: rect.y + 2,
      });
    }
  }
};

/**
 * Renders lanes as bands one above the other in a rect.
 */
const drawBands = (grid: Grid, ctx: FrameContext, lanes: StoryLane[], rect: Rect): void => {
  const top = rect.y;
  const h = rect.h;
  /* A band holds its header, its lines and a blank row under them.
     Each lane first gets the rows its shortest telling needs; rows left over go to the lanes that
     can tell more. */
  const least = lanes.map(lane => laneLines(ctx, lane, rect.w, 0).lines.length + 2);
  const most = lanes.map(lane => laneLines(ctx, lane, rect.w).lines.length + 2);
  const heights = bandHeights(least, h);
  if (least.reduce((sum, rows) => sum + rows, 0) < h) {
    /* Rows left over go round the lanes one at a time, so every lane can tell more before any tells
       all. */
    let spare = h - least.reduce((sum, rows) => sum + rows, 0);
    lanes.forEach((_, index) => {
      heights[index] = least[index];
    });
    let wanting = true;
    while (spare > 0 && wanting) {
      wanting = false;
      lanes.forEach((_, index) => {
        if (spare > 0 && heights[index] < most[index]) {
          heights[index] += 1;
          spare -= 1;
          wanting = true;
        }
      });
    }
    heights[heights.length - 1] += spare;
  }
  let y = top;
  lanes.forEach((lane, index) => {
    const height = heights[index];
    if (height >= 2) {
      drawLane(grid, ctx, lane, { h: height - 1, w: rect.w, x: rect.x, y });
    }
    y += height;
  });
};
