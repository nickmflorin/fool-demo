import type { PullRequestRow } from '../state.ts';
import type { FrameContext } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment } from './grid.ts';
import type { CiJobRow, CiJobState, CiRunRow, CiStepRow } from '../activity.ts';

import { failureLine, latestRuns } from '../activity.ts';
import { plainTitle, plural } from '../words.ts';

import { drawFooter, drawHeader, panel } from './chrome.ts';
import { fit, width } from './grid.ts';
import { mix, Palette, span, SpinnerFrames } from './theme.ts';

const spinner = (display: number): string =>
  SpinnerFrames[Math.floor(display * 12) % SpinnerFrames.length];

const StateColor = {
  cancelled: Palette.faint,
  failed: Palette.red,
  passed: Palette.green,
  pending: Palette.faint,
  queued: Palette.faint,
  skipped: Palette.faint,
  started: Palette.amber,
} as const;

const glyphOf = (state: keyof typeof StateColor, display: number): string =>
  state === 'passed'
    ? '✓'
    : state === 'failed'
      ? '✗'
      : state === 'started'
        ? spinner(display)
        : state === 'skipped' || state === 'cancelled'
          ? '⊘'
          : '◌';

/**
 * How long a job or step has run: its duration once done, the run clock's count while running.
 */
const elapsed = (
  ctx: FrameContext,
  startedLog: null | number,
  durationMs: null | number,
): string =>
  durationMs === null
    ? startedLog === null
      ? ''
      : span(ctx.runClock - startedLog)
    : span(durationMs / 1000);

/**
 * Each step of a job as one glyph, so a list row shows a run's shape at a glance.
 */
const stepStrip = (job: CiJobRow | undefined, display: number): Segment[] =>
  job === undefined
    ? []
    : job.steps.map(step => ({
        bold: step.state === 'failed',
        fg: StateColor[step.state],
        text: glyphOf(step.state, display),
      }));

/**
 * The pull request a stacked change waits on, or null when it targets main.
 */
const parentOf = (rows: PullRequestRow[], row: PullRequestRow): null | PullRequestRow =>
  row.base === 'main' ? null : (rows.find(other => other.head === row.base) ?? null);

/**
 * The run to draw: the one chosen, else one running now, else the one that changed last.
 */
export const ciFocus = (
  runs: CiRunRow[],
  chosen: CiRunRow | undefined,
): { number: null | number; run: CiRunRow | undefined } => {
  if (chosen !== undefined) {
    return { number: chosen.pullRequest, run: chosen };
  }
  const running = [...runs].reverse().find(run => run.state === 'started');
  const latest = [...runs].sort((a, b) => b.changedDisplay - a.changedDisplay).at(0);
  const run = running ?? latest;
  return { number: run?.pullRequest ?? null, run };
};

/**
 * One job as a box in the run's graph.
 */
const drawJob = (
  grid: Grid,
  ctx: FrameContext,
  job: CiJobRow,
  x: number,
  y: number,
  w: number,
  waitingOn: string,
): void => {
  const color = StateColor[job.state];
  const flash =
    job.state === 'failed' ? Math.max(0, 1 - (ctx.display - job.changedDisplay) / 1.2) : 0;
  const bg = mix(Palette.background, color, job.state === 'queued' ? 0.04 : 0.1 + flash * 0.3);
  const edge = {
    bg,
    fg: color,
  };
  for (let row = 0; row < 4; row += 1) {
    grid.paint(x, y + row, w, { bg });
  }
  grid.put(x, y, `╭${'─'.repeat(w - 2)}╮`, edge);
  grid.put(x, y + 3, `╰${'─'.repeat(w - 2)}╯`, edge);
  grid.put(x, y + 1, '│', edge);
  grid.put(x, y + 2, '│', edge);
  grid.put(x + w - 1, y + 1, '│', edge);
  grid.put(x + w - 1, y + 2, '│', edge);
  const time = elapsed(ctx, job.startedLog, job.durationMs);
  grid.segments(
    x + 2,
    y + 1,
    [
      { bg, bold: true, fg: color, text: `${glyphOf(job.state, ctx.display)} ` },
      { bg, bold: true, fg: Palette.title, text: job.name },
    ],
    w - 4 - width(time),
  );
  grid.put(x + w - 2 - width(time), y + 1, time, { bg, fg: Palette.muted });
  const done = job.steps.filter(step => step.state === 'passed' || step.state === 'failed').length;
  const failed = job.steps.filter(step => step.state === 'failed').length;
  const n = job.steps.length;
  const notes =
    job.state === 'queued'
      ? [waitingOn === '' ? 'queued' : `waits for ${waitingOn}`, 'queued']
      : failed > 0
        ? [
            `${failed} of ${plural(n, 'step')} failed`,
            `${failed} of ${n} failed`,
            `${failed} failed`,
            `✗ ${failed}`,
          ]
        : [
            `${done} of ${plural(n, 'step')} done`,
            `${done} of ${plural(n, 'step')}`,
            `${done}/${n} steps`,
            `${done}/${n}`,
          ];
  const note = notes.find(text => width(text) <= w - 5) ?? '';
  grid.put(x + 3, y + 2, note, { bg, fg: failed > 0 ? Palette.red : Palette.muted });
};

/**
 * Draws the connector between two jobs: dots run along it while the job it leads to is waiting on a
 * running one.
 */
const drawEdge = (
  grid: Grid,
  ctx: FrameContext,
  from: CiJobRow,
  x: number,
  y: number,
  length: number,
): void => {
  const color =
    from.state === 'passed' ? Palette.green : from.state === 'failed' ? Palette.red : Palette.rail;
  for (let i = 0; i < length - 1; i += 1) {
    grid.put(x + i, y, '─', { fg: color });
  }
  grid.put(x + length - 1, y, '▶', { fg: color });
  if (from.state === 'started') {
    const dot = Math.floor(ctx.display * 10) % Math.max(1, length - 1);
    grid.put(x + dot, y, '•', { bold: true, fg: Palette.amber });
  }
};

/**
 * Returns the lines under a step: why it failed, or what the tests counted.
 */
const stepNotes = (step: CiStepRow): { bad: boolean; text: string }[] => {
  switch (step.state) {
    case 'failed':
      return (step.failures.length > 0 ? step.failures.map(failureLine) : step.output)
        .slice(0, 4)
        .map(text => ({ bad: true, text }));
    case 'passed':
      return step.output.length > 0 && step.name === 'Tests'
        ? [{ bad: false, text: step.output.join(' · ') }]
        : [];
    case 'pending':
    case 'skipped':
    case 'started':
      return [];
  }
};

/**
 * A step row, and under a failed step the lines of output that say why.
 */
const drawStep = (
  grid: Grid,
  ctx: FrameContext,
  step: CiStepRow,
  x: number,
  y: number,
  w: number,
  room: number,
): number => {
  const color = StateColor[step.state];
  const time = elapsed(ctx, step.startedLog, step.durationMs);
  const fresh = Math.max(0, 1 - (ctx.display - step.changedDisplay) / 0.8);
  const bg =
    step.state === 'started'
      ? mix(Palette.background, Palette.amber, 0.08)
      : fresh > 0
        ? mix(Palette.background, color, fresh * 0.25)
        : undefined;
  if (bg !== undefined) {
    grid.paint(x, y, w, { bg });
  }
  grid.segments(
    x + 1,
    y,
    [
      { bg, bold: true, fg: color, text: `${glyphOf(step.state, ctx.display)} ` },
      {
        bg,
        bold: step.state === 'failed',
        fg: step.state === 'pending' ? Palette.faint : Palette.text,
        text: step.name,
      },
    ],
    w - 2 - width(time),
  );
  grid.put(x + w - 1 - width(time), y, time, { bg, fg: Palette.muted });
  const notes = stepNotes(step).slice(0, Math.max(0, room - 1));
  notes.forEach(({ bad, text }, index) => {
    const row = y + 1 + index;
    if (!bad) {
      grid.put(x + 5, row, fit(text, w - 7), { fg: Palette.faint });
      return;
    }
    const shade = mix(Palette.background, Palette.red, 0.07);
    grid.paint(x + 3, row, w - 4, { bg: shade });
    grid.segments(
      x + 3,
      row,
      [
        { bg: shade, fg: Palette.red, text: '│ ' },
        { bg: shade, fg: /^FAIL|error/.test(text) ? Palette.white : Palette.text, text },
      ],
      w - 5,
    );
  });
  return 1 + notes.length;
};

/**
 * The left column: every pull request with its latest run's shape, then what is waiting on what.
 */
const drawList = (grid: Grid, ctx: FrameContext, rect: Rect, focus: null | number): void => {
  const rows = Object.values(ctx.state.pullRequests).sort((a, b) => a.number - b.number);
  const runs = latestRuns(ctx.state.activity);
  panel(grid, rect, [
    { bold: true, fg: Palette.title, text: 'PULL REQUESTS' },
    { fg: Palette.faint, text: '  latest run' },
  ]);
  const inner = rect.w - 4;
  let y = rect.y + 1;
  const queueRows = 6;
  const bottom = rect.y + rect.h - 1 - queueRows;
  for (const row of rows) {
    if (y + 1 >= bottom) {
      break;
    }
    const run = runs.get(row.number);
    const parent = parentOf(rows, row);
    const selected = row.number === focus;
    const bg = selected ? mix(Palette.background, Palette.accent, 0.14) : undefined;
    if (bg !== undefined) {
      grid.paint(rect.x + 1, y, rect.w - 2, { bg });
      grid.paint(rect.x + 1, y + 1, rect.w - 2, { bg });
    }
    const state = run?.state ?? null;
    const glyph = row.merged
      ? '✓'
      : parent === null
        ? state === null
          ? '◌'
          : glyphOf(state, ctx.display)
        : '⤴';
    const color = row.merged
      ? Palette.faint
      : parent === null
        ? state === null
          ? Palette.faint
          : StateColor[state]
        : Palette.violet;
    grid.segments(
      rect.x + 2,
      y,
      [
        { bg, bold: true, fg: Palette.accent, text: selected ? '▸' : ' ' },
        { bg, bold: true, fg: color, text: `${glyph} ` },
        { bg, bold: true, fg: row.merged ? Palette.faint : Palette.title, text: `#${row.number} ` },
        { bg, fg: row.merged ? Palette.faint : Palette.text, text: plainTitle(row.title) },
      ],
      inner,
    );
    const second: Segment[] =
      parent !== null && !row.merged
        ? [{ bg, fg: Palette.violet, text: `waits for #${parent.number} to reach main` }]
        : run === undefined
          ? [{ bg, fg: Palette.faint, text: row.merged ? 'merged' : 'no run yet' }]
          : [
              {
                bg,
                fg: Palette.faint,
                text: `run ${run.attempt > 1 ? `${run.attempt} ` : ''}${run.sha.slice(0, 7)} `,
              },
              ...stepStrip(run.jobs[0], ctx.display).map(part => ({ ...part, bg })),
              {
                bg,
                fg: StateColor[run.jobs[1]?.state ?? 'queued'],
                text: ` ${glyphOf(run.jobs[1]?.state ?? 'queued', ctx.display)}`,
              },
            ];
    grid.segments(rect.x + 6, y + 1, second, inner - 4);
    y += 2;
  }
  const qy = bottom;
  grid.put(rect.x + 1, qy, '─'.repeat(rect.w - 2), { fg: Palette.rail });
  grid.segments(rect.x + 2, qy, [{ bold: true, fg: Palette.title, text: ' WAITING ON ' }], inner);
  const waits: Segment[][] = [];
  for (const row of rows.filter(entry => !entry.merged)) {
    const parent = parentOf(rows, row);
    if (parent !== null) {
      waits.push([
        { bold: true, fg: Palette.title, text: `#${row.number}` },
        { fg: Palette.muted, text: ` waits for #${parent.number} to land` },
      ]);
    } else if (row.leftOpen) {
      waits.push([
        { bold: true, fg: Palette.title, text: `#${row.number}` },
        { fg: Palette.amber, text: ' waits for a person to decide' },
      ]);
    } else if (runs.get(row.number)?.state === 'started') {
      waits.push([
        { bold: true, fg: Palette.title, text: `#${row.number}` },
        { fg: Palette.muted, text: ' waits for CI' },
      ]);
    } else if (row.checks === 'failing') {
      waits.push([
        { bold: true, fg: Palette.title, text: `#${row.number}` },
        { fg: Palette.red, text: ' waits for a fix to its checks' },
      ]);
    } else if (row.queuePosition !== null) {
      waits.push([
        { bold: true, fg: Palette.title, text: `#${row.number}` },
        { fg: Palette.green, text: ` waits its turn to land (${row.queuePosition})` },
      ]);
    }
  }
  waits
    .slice(0, queueRows - 1)
    .forEach((parts, index) => grid.segments(rect.x + 3, qy + 1 + index, parts, inner - 1));
  if (waits.length === 0) {
    grid.put(rect.x + 3, qy + 1, 'nothing is waiting', { fg: Palette.faint });
  }
};

/**
 * Counts the runs that passed on a pull request with a failed run before them, oldest run first.
 */
const repairsIn = (runs: readonly CiRunRow[]): number => {
  const broken = new Set<number>();
  let repairs = 0;
  for (const run of runs) {
    switch (run.state) {
      case 'cancelled':
      case 'started':
        break;
      case 'failed':
        broken.add(run.pullRequest);
        break;
      case 'passed':
        repairs += broken.has(run.pullRequest) ? 1 : 0;
        break;
    }
  }
  return repairs;
};

/**
 * The health strip: how many changes are green, red and waiting, and how CI has gone so far.
 */
const drawHealth = (grid: Grid, ctx: FrameContext, y: number): void => {
  const rows = Object.values(ctx.state.pullRequests).filter(row => !row.merged);
  const runs = ctx.state.activity.ciRuns;
  const latest = latestRuns(ctx.state.activity);
  const green = rows.filter(row => latest.get(row.number)?.state === 'passed').length;
  const red = rows.filter(row => latest.get(row.number)?.state === 'failed').length;
  const running = rows.filter(row => latest.get(row.number)?.state === 'started').length;
  const waiting = rows.length - green - red - running;
  const failedRuns = runs.filter(run => run.state === 'failed').length;
  const repaired = repairsIn(runs);
  const part = (glyph: string, count: number, word: string, color: string): Segment[] => [
    { bold: true, fg: count > 0 ? color : Palette.faint, text: `${glyph} ` },
    { bold: true, fg: count > 0 ? Palette.white : Palette.faint, text: String(count) },
    { fg: Palette.muted, text: ` ${word}   ` },
  ];
  grid.segments(
    1,
    y,
    [
      { bold: true, fg: Palette.title, text: ' HEALTH  ' },
      ...part('✓', green, 'green', Palette.green),
      ...part('✗', red, 'red', Palette.red),
      ...part(spinner(ctx.display), running, 'running', Palette.amber),
      ...part('◌', waiting, 'waiting', Palette.muted),
      { fg: Palette.rail, text: '│  ' },
      { fg: Palette.muted, text: 'RUNS ' },
      { bold: true, fg: Palette.white, text: `${runs.length}` },
      { fg: Palette.muted, text: '  FAILED ' },
      { bold: true, fg: failedRuns > 0 ? Palette.red : Palette.faint, text: `${failedRuns}` },
      { fg: Palette.muted, text: '  GREEN AGAIN AFTER A FIX ' },
      { bold: true, fg: repaired > 0 ? Palette.green : Palette.faint, text: `${repaired}` },
    ],
    ctx.cols - 2,
  );
};

/**
 * Defines which job's steps are worth showing first: the one running, then one that failed.
 */
const JobRank = {
  cancelled: 2,
  failed: 1,
  passed: 2,
  queued: 2,
  started: 0,
} as const satisfies Record<CiJobState, number>;

/**
 * Finds the job whose steps are shown. A job that waits on others only gathers their results.
 */
const openJob = ({ jobs }: CiRunRow): CiJobRow | undefined =>
  jobs
    .filter(job => job.needs.length === 0)
    .sort((a, b) => JobRank[a.state] - JobRank[b.state])
    .at(0);

/**
 * Returns the rows a run takes drawn whole: its frame, its runs, the job graph, and every step with
 * the lines under it.
 */
const runHeight = (run: CiRunRow): number =>
  (openJob(run)?.steps ?? []).reduce((rows, step) => rows + 1 + stepNotes(step).length, 11);

/**
 * Renders the CI screen: the health strip, every pull request's runs down the left, and beside them
 * the chosen run the way GitHub Actions draws one, over as many of the others as fit whole.
 */
export const drawCi = (
  grid: Grid,
  ctx: FrameContext,
  chosen: CiRunRow | undefined,
): { w: number; x: number } => {
  const { cols, rows } = ctx;
  const gap = drawHeader(grid, ctx);
  drawHealth(grid, ctx, 1);
  const runs = ctx.state.activity.ciRuns;
  const { number, run } = ciFocus(runs, chosen);
  const listW = cols >= 140 ? 46 : 40;
  const top = 2;
  const bottom = rows - 1;
  drawList(grid, ctx, { h: bottom - top, w: listW, x: 0, y: top }, number);
  // The chosen run first, then the earlier runs of its pull request, then the others, newest first.
  const others = runs
    .filter(other => other !== run)
    .sort(
      (a, b) =>
        Number(b.pullRequest === number) - Number(a.pullRequest === number) ||
        b.startedLog - a.startedLog,
    );
  const shown = run === undefined ? [] : [run, ...others];
  const tops = shown.map((_run, index) =>
    shown.slice(0, index).reduce((y, above) => y + runHeight(above), top),
  );
  const whole = Math.max(
    1,
    shown.filter((entry, index) => (tops[index] ?? top) + runHeight(entry) <= bottom).length,
  );
  if (shown.length === 0) {
    drawCiRun(grid, ctx, { h: bottom - top, w: cols - listW, x: listW, y: top }, number, run);
  }
  shown.slice(0, whole).forEach((entry, index) => {
    const y = tops[index] ?? top;
    // The last one runs down to the bottom, level with the list.
    const h = index === whole - 1 ? bottom - y : runHeight(entry);
    drawCiRun(grid, ctx, { h, w: cols - listW, x: listW, y }, entry.pullRequest, entry);
  });
  drawFooter(grid, ctx);
  return gap;
};

/**
 * Renders one run in its frame: every run of its pull request, the job graph, and the open job's
 * steps with failures expanded.
 */
export const drawCiRun = (
  grid: Grid,
  ctx: FrameContext,
  rect: Rect,
  number: null | number,
  run: CiRunRow | undefined,
): void => {
  const runs = ctx.state.activity.ciRuns;
  const pr = number === null ? undefined : ctx.state.pullRequests[number];
  panel(grid, rect, [
    { bold: true, fg: Palette.title, text: 'CI RUN' },
    ...(pr === undefined
      ? []
      : [{ fg: Palette.text, text: `  #${pr.number} ${plainTitle(pr.title)}` }]),
  ]);
  const x = rect.x + 2;
  const w = rect.w - 4;
  if (pr === undefined || run === undefined) {
    const parent = pr === undefined ? null : parentOf(Object.values(ctx.state.pullRequests), pr);
    grid.put(
      x + 1,
      rect.y + 2,
      fit(
        parent === null || pr === undefined
          ? 'No CI run yet. A run starts when a change is pushed to a pull request into main.'
          : `#${pr.number} is stacked on #${parent.number}: its CI runs once it targets main, ` +
              'so it waits for its parent to reach main',
        w - 2,
      ),
      { fg: Palette.muted },
    );
    return;
  }
  let y = rect.y + 1;
  /* Every run of this pull request, oldest first, the shown one lit: a rerun after a fix sits
     beside the run it follows. */
  const history = runs.filter(entry => entry.pullRequest === run.pullRequest);
  const chips: Segment[] = [{ fg: Palette.faint, text: 'runs  ' }];
  history.forEach((entry, index) => {
    const lit = entry.runId === run.runId;
    const bg = lit ? mix(Palette.background, StateColor[entry.state], 0.25) : Palette.panel;
    chips.push({
      bg,
      bold: true,
      fg: StateColor[entry.state],
      text: ` ${glyphOf(entry.state, ctx.display)} `,
    });
    chips.push({
      bg,
      bold: lit,
      fg: lit ? Palette.white : Palette.muted,
      text:
        `#${index + 1} ${entry.sha.slice(0, 7)}` +
        `${entry.attempt > 1 ? ` attempt ${entry.attempt}` : ''} `,
    });
    chips.push({ text: '  ' });
  });
  grid.segments(x, y, chips, w);
  const total =
    run.endedLog === null ? ctx.runClock - run.startedLog : run.endedLog - run.startedLog;
  const status =
    run.state === 'started'
      ? `running for ${span(total)}`
      : run.state === 'passed'
        ? `passed in ${span(total)}`
        : run.state === 'failed'
          ? `failed after ${span(total)}`
          : 'cancelled';
  const room =
    rect.w -
    4 -
    Math.min(
      rect.w - 4,
      chips.reduce((sum, chip) => sum + width(chip.text), 0),
    ) -
    1;
  const long = `${status} · on ${run.sha.slice(0, 7)} → ${pr.base} `;
  const label = width(long) <= room ? long : width(status) + 1 <= room ? `${status} ` : '';
  if (label !== '') {
    grid.put(rect.x + rect.w - 2 - width(label), y, label, {
      bold: run.state !== 'passed',
      fg: StateColor[run.state],
    });
  }
  y += rect.h >= 14 ? 2 : 1;

  const jobs = run.jobs;
  const boxW = Math.min(34, Math.floor((w - 10) / Math.max(1, jobs.length)));
  const gap = 8;
  jobs.forEach((job, index) => {
    const jx = x + 2 + index * (boxW + gap);
    const waitingOn = job.needs
      .filter(need => jobs.find(other => other.id === need)?.state !== 'passed')
      .join(', ');
    drawJob(grid, ctx, job, jx, y, boxW, waitingOn);
    if (index > 0) {
      drawEdge(grid, ctx, jobs[index - 1], jx - gap, y + 1, gap);
    }
  });
  const workspaces = run.workspaces.length > 0 ? `workspaces ${run.workspaces.join(', ')}` : '';
  if (workspaces !== '') {
    grid.put(
      x + 2 + jobs.length * (boxW + gap),
      y + 1,
      fit(workspaces, Math.max(0, w - 2 - jobs.length * (boxW + gap))),
      { fg: Palette.faint },
    );
  }
  y += 4;
  if (y >= rect.y + rect.h - 1) {
    return;
  }

  const job = openJob(run);
  if (job === undefined) {
    return;
  }
  grid.segments(
    x,
    y,
    [
      { bold: true, fg: Palette.title, text: `${job.name}` },
      ...[
        '  every step runs even after one fails, so one run reports every failure',
        '  every step runs, so one run reports every failure',
        '  every step runs, even after a failure',
      ]
        .filter(text => width(job.name) + width(text) <= w)
        .slice(0, 1)
        .map(text => ({ fg: Palette.faint, text })),
    ],
    w,
  );
  grid.put(x, y + 1, '─'.repeat(w), { fg: Palette.rail });
  y += 2;
  const last = rect.y + rect.h - 2;
  for (const step of job.steps) {
    if (y > last) {
      break;
    }
    y += drawStep(grid, ctx, step, x, y, w, last - y + 1);
  }
};
