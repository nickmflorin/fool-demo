import type { FrameContext } from './context.ts';
import type { Rect } from './effects.ts';
import type { Segment } from './grid.ts';

import { drawBoard } from './board.ts';
import {
  centered,
  drawCaption,
  drawFooter,
  drawHeader,
  drawToasts,
  drawTooSmall,
  labelSegments,
  panel,
  segmentsWidth,
} from './chrome.ts';
import { MinColumns, MinRows } from './context.ts';
import { drawCounters } from './counters.ts';
import { drawDesk } from './desk.ts';
import { bannerLines, bigWidth, drawConfetti, drawSolidLines } from './effects.ts';
import { drawFlow, drawLegend, FlowRows } from './flow.ts';
import { Grid, width } from './grid.ts';
import { drawActivity, drawAgents, drawGuardrails, drawStacks, guardStops } from './panels.ts';
import { drawPipeline, laneRows } from './pipeline.ts';
import { drawProgress, runProgress } from './progress.ts';
import { flowBand } from './skillflow.ts';
import { drawStream } from './stream.ts';
import { drawSummary } from './summary.ts';
import { drawSystem } from './system.ts';
import { drawTeam, teamRows } from './team.ts';
import { mix, Palette, Spark, tokens } from './theme.ts';

const panelTitle = (grid: Grid, x: number, y: number, parts: Segment[], limit: number): void => {
  grid.segments(x, y, [{ text: ' ' }, ...parts, { text: ' ' }], limit);
};

const sparkline = (ctx: FrameContext, samples: number, step: number): string => {
  const cap = Math.max(1, ctx.state.run?.agentCap ?? 8);
  const history = ctx.state.concurrency;
  let out = '';
  for (let index = samples - 1; index >= 0; index -= 1) {
    const at = ctx.runClock - index * step;
    let running = 0;
    for (const point of history) {
      if (point.log <= at) {
        running = point.running;
      } else {
        break;
      }
    }
    out +=
      at < 0
        ? ' '
        : Spark[Math.min(Spark.length - 1, Math.round((running / cap) * (Spark.length - 1)))]!;
  }
  return out;
};

const drawTableStats = (grid: Grid, ctx: FrameContext): void => {
  const { state } = ctx;
  const running = state.agents.filter(agent => agent.finished === null).length;
  const cap = state.run?.agentCap ?? 0;
  const prs = Object.values(state.pullRequests);
  const merged = prs.filter(row => row.merged).length;
  const { issuesDone, issuesReady } = runProgress(state);
  const reviews = state.reviews.approve + state.reviews.changes + state.reviews.comment;
  const line: Segment[] = [
    { fg: Palette.muted, text: ' agents ' },
    { bold: true, fg: Palette.agent, text: `${running}/${cap} ` },
    { fg: Palette.agent, text: sparkline(ctx, 16, 45) },
    { fg: Palette.muted, text: '   issues done ' },
    { bold: true, fg: Palette.text, text: `${issuesDone}/${issuesReady}` },
    { fg: Palette.muted, text: '   reviews ' },
    { bold: true, fg: Palette.text, text: String(reviews) },
    { fg: Palette.muted, text: '   tokens ' },
    { bold: true, fg: Palette.text, text: tokens(state.tokens) },
    { fg: Palette.muted, text: '   stops ' },
    { bold: true, fg: Palette.red, text: String(guardStops(ctx)) },
    { fg: Palette.muted, text: '   human inputs ' },
    { bold: true, fg: Palette.you, text: String(state.humanInputs) },
  ];
  grid.segments(0, 1, line, ctx.cols);
  const counter = ` MERGED ${merged}/${prs.length} `;
  const age = state.lastMergeDisplay === null ? 99 : ctx.display - state.lastMergeDisplay;
  const glow = age >= 0 && age < 1.2 ? 1 - age / 1.2 : 0;
  grid.put(ctx.cols - width(counter) - 1, 1, counter, {
    bg: glow > 0 ? mix(Palette.background, Palette.green, 0.4 + 0.6 * glow) : undefined,
    bold: true,
    fg: glow > 0.3 ? Palette.ink : Palette.green,
  });
};

/**
 * The table view: one row per pull request, with the agents, the stacks and the activity feed under it.
 */
const drawTable = (grid: Grid, ctx: FrameContext): void => {
  const { cols, rows } = ctx;
  drawHeader(grid, ctx);
  drawTableStats(grid, ctx);
  const wide = cols >= 140;
  const border = { fg: Palette.border };
  const pipelineTop = 2;
  const laneCount = Math.min(ctx.state.developers.length > 2 ? 14 : 10, Math.max(3, rows - 17));
  const separator = pipelineTop + 2 + laneCount;
  const bottom = rows - 1;
  const guardSeparator = bottom - 3;

  grid.box(0, pipelineTop, cols, rows - pipelineTop - 1, border);
  const pipelineRect: Rect = { h: laneCount + 1, w: cols - 2, x: 1, y: pipelineTop + 1 };
  const rowsY = drawPipeline(grid, ctx, pipelineRect, wide);
  const lanes = laneRows(ctx);
  const openPrs = lanes.filter(lane => lane.kind === 'pr' && !lane.row.merged).length;
  const waitingIssues = lanes.filter(lane => lane.kind === 'issue').length;
  panelTitle(
    grid,
    2,
    pipelineTop,
    [
      { bold: true, fg: Palette.title, text: 'PIPELINE' },
      {
        fg: Palette.muted,
        text: `  ${openPrs} open pull request${openPrs === 1 ? '' : 's'} · ${waitingIssues} issue${waitingIssues === 1 ? '' : 's'} without one`,
      },
    ],
    cols - 4,
  );

  const agentsW = 46;
  const stacksW = wide ? 38 : 0;
  const agentsRight = agentsW;
  const stacksRight = agentsRight + stacksW;
  grid.hline(0, separator, cols, '├', '┤', border);
  grid.put(agentsRight, separator, '┬', border);
  if (wide) {
    grid.put(stacksRight, separator, '┬', border);
  }
  grid.hline(0, guardSeparator, cols, '├', '┤', border);
  grid.put(agentsRight, guardSeparator, '┴', border);
  if (wide) {
    grid.put(stacksRight, guardSeparator, '┴', border);
  }
  const middleTop = separator + 1;
  const middleH = guardSeparator - middleTop;
  grid.vline(agentsRight, middleTop, middleH, border);
  if (wide) {
    grid.vline(stacksRight, middleTop, middleH, border);
  }

  const running = ctx.state.agents.filter(agent => agent.finished === null).length;
  panelTitle(
    grid,
    2,
    separator,
    [
      { bold: true, fg: Palette.title, text: 'AGENTS' },
      { fg: Palette.muted, text: `  ${running} running · ${ctx.state.agentsLaunched} launched` },
    ],
    agentsW - 3,
  );
  drawAgents(grid, ctx, { h: middleH, w: agentsW - 1, x: 1, y: middleTop });
  if (wide) {
    panelTitle(
      grid,
      agentsRight + 2,
      separator,
      [{ bold: true, fg: Palette.title, text: 'STACKS' }],
      stacksW - 3,
    );
    drawStacks(grid, ctx, { h: middleH, w: stacksW - 1, x: agentsRight + 1, y: middleTop });
  }
  const activityX = (wide ? stacksRight : agentsRight) + 1;
  panelTitle(
    grid,
    activityX + 1,
    separator,
    [{ bold: true, fg: Palette.title, text: 'ACTIVITY' }],
    cols - activityX - 3,
  );
  drawActivity(grid, ctx, { h: middleH, w: cols - activityX - 1, x: activityX, y: middleTop });

  panelTitle(
    grid,
    2,
    guardSeparator,
    [
      { bold: true, fg: Palette.title, text: 'GUARDRAILS' },
      { fg: Palette.muted, text: `  ${guardStops(ctx)} stops · 0 overrides` },
    ],
    cols - 4,
  );
  drawGuardrails(grid, ctx, { h: 2, w: cols - 2, x: 1, y: guardSeparator + 1 });

  const merges = Object.values(ctx.state.pullRequests).filter(
    row => row.mergedDisplay !== null && ctx.display - row.mergedDisplay < 1.6,
  );
  for (const row of merges) {
    const y = rowsY.get(row.number) ?? pipelineRect.y + 2;
    drawConfetti(
      grid,
      pipelineRect,
      Math.floor(cols * 0.62),
      y,
      row.number * 7919,
      ctx.display - (row.mergedDisplay ?? 0),
    );
  }
  drawFooter(grid, ctx);
};

/**
 * The flow view: counters, the transit map, the caption, then the system panel beside the agents and the team.
 */
const drawFlowView = (grid: Grid, ctx: FrameContext): void => {
  const { cols, rows } = ctx;
  const tall = rows >= 40;
  drawHeader(grid, ctx);
  if (tall) {
    drawProgress(grid, ctx, 1);
  }
  let y = tall ? 2 : 1;
  drawCounters(grid, ctx, y, tall);
  y += tall ? 4 : 2;
  drawLegend(grid, ctx, y);
  y += 1;
  drawFlow(grid, ctx, y);
  y += FlowRows;
  const captionRows = tall ? 3 : 1;
  drawCaption(grid, ctx, y, captionRows);
  y += captionRows;

  const h = rows - 1 - y;
  const rightW = cols >= 140 ? 64 : 50;
  const teamH = Math.min(teamRows(ctx), Math.max(4, h - 8));
  drawSystem(grid, ctx, { h, w: cols - rightW, x: 0, y });
  drawStream(grid, ctx, { h: h - teamH, w: rightW, x: cols - rightW, y });
  drawTeam(grid, ctx, { h: teamH, w: rightW, x: cols - rightW, y: y + h - teamH });
  drawFooter(grid, ctx);
};

const drawTitle = (grid: Grid, ctx: FrameContext): void => {
  const banner = bannerLines(ctx.cols);
  const bannerW = bigWidth(banner);
  const top = Math.max(1, Math.floor(ctx.rows / 2) - banner.length);
  const reveal = Math.min(1, ctx.show.local / 0.6);
  const columns = Math.ceil(bannerW * reveal);
  drawSolidLines(
    grid,
    banner.map(line => Array.from(line).slice(0, columns).join('')),
    Math.floor((ctx.cols - bannerW) / 2),
    top,
  );
  const product = ctx.state.run?.product ?? '';
  const developers = ctx.state.developers.length;
  const who =
    developers > 2
      ? `${developers} developers, each with a fleet of agents`
      : 'one sentence, a fleet of agents';
  const line: Segment[] = [
    ...labelSegments(ctx),
    { fg: Palette.text, text: `   ${product} · ${who} · a whole run as a time lapse` },
  ];
  grid.segments(
    Math.max(0, Math.floor((ctx.cols - segmentsWidth(line)) / 2)),
    top + banner.length + 2,
    line,
    ctx.cols,
  );
  drawFooter(grid, ctx);
};

/**
 * The live screen before the first event: what it is waiting for, and how to start something to watch.
 */
const drawLiveWaiting = (grid: Grid, ctx: FrameContext): void => {
  drawHeader(grid, ctx);
  const live = ctx.live!;
  const dots = '.'.repeat(1 + (Math.floor(ctx.display * 2) % 3));
  const middle = Math.floor(ctx.rows / 2) - 3;
  const lines: Segment[][] = [
    [
      {
        bold: true,
        fg: Palette.title,
        text:
          live.idle === true
            ? `Waiting for a run to start${dots}`
            : live.recording === true
              ? `Starting the run: waiting for its first event${dots}`
              : live.missing
                ? `Waiting for ${live.path} to appear${dots}`
                : `Waiting for the first event in ${live.path}${dots}`,
      },
    ],
    [],
    [
      {
        fg: Palette.muted,
        text: 'The screens fill in as the run writes its log, one event at a time.',
      },
    ],
    ...(live.idle === true
      ? [
          [],
          [
            { fg: Palette.muted, text: 'Press ' },
            { bold: true, fg: Palette.title, text: 'q' },
            { fg: Palette.muted, text: ', then ' },
            { bold: true, fg: Palette.title, text: 'D' },
            { fg: Palette.muted, text: ' on Home, to start one.' },
          ],
        ]
      : []),
    ...(live.recording === true
      ? []
      : [
          [],
          [
            {
              fg: Palette.muted,
              text: 'To watch a scripted run as if it were live, in another terminal:',
            },
          ],
          [
            {
              bold: true,
              fg: Palette.accent,
              // The script's first argument is the log it reads; the second is the one this screen follows.
              text: `yarn workspace @larder/demo mission-control:simulate mission-control/recordings/scenario.jsonl ${live.path}`,
            },
          ],
        ]),
  ];
  lines.forEach((line, index) => centered(grid, middle + index, line));
  drawFooter(grid, ctx);
};

export const tooSmall = (cols: number, rows: number): boolean =>
  cols < MinColumns || rows < MinRows;

/**
 * One frame of the demo: the title card, the run in either view, or the summary.
 */
export const renderShow = (ctx: FrameContext): Grid => {
  if (tooSmall(ctx.cols, ctx.rows)) {
    return drawTooSmall(ctx.cols, ctx.rows, MinColumns, MinRows);
  }
  const grid = new Grid(ctx.cols, ctx.rows);
  if (ctx.live?.waiting === true) {
    drawLiveWaiting(grid, ctx);
  } else if (ctx.show.active === 'title') {
    drawTitle(grid, ctx);
  } else if (ctx.show.active === 'summary') {
    drawSummary(grid, ctx);
    drawFooter(grid, ctx);
  } else {
    // Toasts ride inside the skill flow's border, or the panel filling the screen, so they never cut a panel's edge.
    const map = drawDesk(grid, ctx);
    const flow = map.panels.find(entry => entry.id === 'flow');
    const other = map.panels[0]?.rect;
    const area =
      flow === undefined
        ? other === undefined
          ? { h: 8, w: ctx.cols - 1, x: 0, y: 3 }
          : { h: 4, w: other.w - 3, x: other.x + 1, y: other.y + 1 }
        : flowBand(flow.rect);
    drawToasts(grid, ctx, area);
  }
  return grid;
};

export { panel };
