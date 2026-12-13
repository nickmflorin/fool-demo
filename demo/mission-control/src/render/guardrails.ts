import type { FindingRow, ThreadOutcome } from '../activity.ts';
import type { ChangeTrail, Guardrails, NoteTone, Owed } from '../guardrails.ts';
import type { TreeNode } from '../tree.ts';
import type { FrameContext } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment, Style } from './grid.ts';
import type { Cell, ChangeCells, FileLane } from './guard-cells.ts';
import type { GuardMark } from './marks.ts';

import { isFixed, ToolName } from '../activity.ts';
import { CodeStages } from '../events.ts';
import { rootAt } from '../flow.ts';
import { issueAt } from '../live-events.ts';
import { lookup } from '../lookup.ts';
import { tally } from '../outcome.ts';
import { isBuilder } from '../skills.ts';
import { waiting } from '../tree.ts';
import { baseName, plural } from '../words.ts';

import { segmentsWidth } from './chrome.ts';
import { isOpen } from './context.ts';
import { fit } from './grid.ts';
import { cellsOf, findingsOn, isFiring, isJudged, isTold, Later, loudest } from './guard-cells.ts';
import { guardLegend, GuardMarks, markedName } from './marks.ts';
import { developerColor, developerName, Palette, span } from './theme.ts';
import { spinner, treeDeveloper, treeTab } from './tree.ts';
import { ownerOf, writerName, writerOf } from './writers.ts';

type LaneId = 'commit' | 'push' | FileLane;

/**
 * Describes one moment a change is checked, as a column of the panel.
 */
interface Lane {
  id: LaneId;
  /**
   * The cells between the lane's left edge and its words, which the bracket into the commit takes.
   */
  indent: number;
  share: number;
  title: string;
  what: string;
}

interface PlacedLane extends Lane {
  w: number;
  x: number;
}

const Lanes: readonly Lane[] = [
  { id: 'gate', indent: 0, share: 26, title: 'WRITE GATE', what: 'a write waits for its rules' },
  { id: 'written', indent: 0, share: 11, title: 'WRITTEN', what: 'lines' },
  { id: 'format', indent: 0, share: 12, title: 'AFTER WRITE', what: 'formats it' },
  {
    id: 'judge',
    indent: 0,
    share: 24,
    title: 'BACKGROUND JUDGE',
    what: 'a second Claude reads it',
  },
  { id: 'stop', indent: 0, share: 24, title: 'AT STOP', what: 'lint and spelling' },
  { id: 'commit', indent: 5, share: 27, title: 'AT COMMIT', what: 'everything settles here' },
  { id: 'push', indent: 0, share: 15, title: 'PUSH · CI', what: 'types, then tests' },
];

const FileShare = 0.12;

/**
 * Defines how a mark looks for the moment after it changed, before it goes quiet.
 */
const FreshStyle = {
  clean: { bold: true, fg: Palette.green },
  finding: GuardMarks.finding.style,
  fixed: { bold: true, fg: Palette.green },
  held: GuardMarks.held.style,
  later: GuardMarks.later.style,
  running: GuardMarks.running.style,
  unsaid: GuardMarks.unsaid.style,
} as const satisfies Record<GuardMark, Style>;

/**
 * Defines how long a cell that just changed stays bright, in display seconds.
 */
const FreshSeconds = 2.5;

/**
 * Defines how long a landed commit stays lit, and how long a writer that finished stays shown.
 */
const LandedSeconds = 6;

/**
 * Defines the fewest rows a change takes, so its commit has room to say how it ended.
 */
const CommitRows = 3;

/**
 * Defines the most rows a developer's band takes. Past it the room goes to the feeds under it, so
 * no row stands empty.
 */
const BandRows = 8;

/**
 * Defines the fewest rows the feeds under the lanes take, their heading included.
 */
const FeedRows = 6;

/**
 * Defines the rows the feeds take where the panel fills the screen.
 */
const OpenFeedRows = 15;

const cellSegments = ({ at, mark, text }: Cell, display: number, w: number): Segment[] => {
  const style = display - at < FreshSeconds ? FreshStyle[mark] : GuardMarks[mark].style;
  return [
    { ...style, text: GuardMarks[mark].icon || spinner(display) },
    { ...style, text: ` ${fit(text, w - 2)}` },
  ];
};

/**
 * Describes one change and whose commit it becomes: a session's, or an agent's own.
 */
interface Change {
  change: ChangeTrail;
  id: string;
  isOver: boolean;
  login: string;
}

/**
 * Describes one developer's changes: those under way, one at its commit first and then the longest
 * at work, so a row moves for a commit alone, and the finished ones, newest first.
 */
interface Fleet {
  login: string;
  open: Change[];
  owed: Partial<Record<'doc-blocks' | 'findings', Owed>>;
  past: Change[];
}

const litUp = ({ commit }: ChangeTrail, display: number): boolean => {
  switch (commit?.state) {
    case 'committed':
      return display - commit.display < LandedSeconds;
    case 'refused':
    case 'restaged':
    case 'started':
      return true;
    case undefined:
      return false;
  }
};

const fleetsOf = (ctx: FrameContext): Fleet[] => {
  const picked = treeDeveloper(ctx.state, treeTab(ctx));
  const changes = Object.entries(ctx.state.activity.guardrails.trails)
    .flatMap(([id, change]): Change[] => {
      const writer = writerOf(ctx.state, id);
      // A session goes on to its reviews after the push, when there is no change of its own left.
      return writer === undefined || change.files.length === 0
        ? []
        : [
            {
              change,
              id,
              isOver: writer.isOver || change.pushed !== null,
              login: writer.developer,
            },
          ];
    })
    .sort((a, b) => b.change.touched - a.change.touched);
  return ctx.state.tree.developers
    .filter(({ login }) => picked === null || login === picked)
    .map(({ login }) => {
      const own = changes.filter(entry => entry.login === login);
      const atWork = own
        .filter(({ change, isOver }) => !isOver || ctx.display - change.touched < LandedSeconds)
        .sort(
          (a, b) =>
            Number(litUp(b.change, ctx.display)) - Number(litUp(a.change, ctx.display)) ||
            a.change.started - b.change.started,
        );
      // Filling the screen, the panel has room for every change drawn out.
      const open = isOpen(ctx.desk)
        ? [...atWork, ...own.filter(entry => !atWork.includes(entry))]
        : atWork.length > 0
          ? atWork
          : own.slice(0, 1);
      return {
        login,
        open,
        owed: lookup(ctx.state.activity.guardrails.owed, login) ?? {},
        past: own.filter(entry => !open.includes(entry)),
      };
    });
};

const isAtCommit = ({ stage }: FindingRow): boolean => {
  switch (stage) {
    case 'after-write':
    case 'ci':
    case 'push':
    case 'stop':
    case 'write-gate':
      return false;
    case 'commit':
      return true;
  }
};

/**
 * Returns the lanes this run has anything for. A real session's log may never say when a file is
 * formatted or judged, and an empty lane for it would read as something that failed to happen. A
 * simulated run tells every lane, so they all stand from the start and none shifts the rest.
 */
const lanesOf = (ctx: FrameContext): Lane[] => {
  const files = Object.values(ctx.state.activity.guardrails.trails).flatMap(trail => trail.files);
  return Lanes.filter(({ id }) => {
    switch (id) {
      case 'commit':
      case 'gate':
      case 'push':
      case 'stop':
      case 'written':
        return true;
      case 'format':
        return ctx.isRealTime !== true || files.some(({ format }) => format !== null);
      case 'judge':
        // Once it has judged a write the lane stays, so the lanes do not shift back and forth.
        return (
          ctx.isRealTime !== true ||
          files.some(({ judge }) => judge !== null) ||
          Object.values(ctx.state.activity.findings).some(
            finding => isJudged(finding) && !isAtCommit(finding),
          )
        );
    }
  });
};

const placed = (lanes: readonly Lane[], rect: Rect): PlacedLane[] => {
  const left = Math.round(rect.w * FileShare);

  const shareBefore = (index: number): number =>
    lanes.slice(0, index).reduce((sum, { share }) => sum + share, 0);

  const startOf = (index: number): number =>
    left + Math.round(((rect.w - left) * shareBefore(index)) / shareBefore(lanes.length));
  return lanes.map((lane, index) => ({
    ...lane,
    w: startOf(index + 1) - startOf(index) - lane.indent - 2,
    x: rect.x + startOf(index) + lane.indent,
  }));
};

/**
 * Returns a count that climbs while agents write and drains as what it counts is settled.
 */
const counter = (label: string, now: number, peak: number): Segment[] => {
  const boxes = Math.min(peak, 8);
  return [
    { fg: Palette.muted, text: `${label} ` },
    { fg: Palette.amber, text: '■'.repeat(Math.min(now, boxes)) },
    { fg: Palette.green, text: '□'.repeat(Math.max(0, boxes - now)) },
    {
      bold: now > 0,
      fg: now > 0 ? Palette.amber : peak > 0 ? Palette.green : Palette.muted,
      text: `${peak > 0 ? ' ' : ''}${now}`,
    },
    { fg: Palette.muted, text: peak > now ? ` of ${peak}` : '' },
  ];
};

/**
 * Draws the bracket that runs every file's row into the one commit, heavy and lit while the commit
 * is under way.
 */
const drawJoin = (
  grid: Grid,
  { x, y }: Pick<Rect, 'x' | 'y'>,
  rows: number,
  lit: null | string,
): void => {
  const [top, bar, middle, end] =
    lit === null ? ['──╮  ', '  │  ', '  ├─▶', '──╯  '] : ['━━┓  ', '  ┃  ', '  ┣━▶', '━━┛  '];
  for (let row = 0; row < rows; row += 1) {
    grid.put(
      x,
      y + row,
      row === 0 ? top : row === rows - 1 ? end : row === joinRow(rows) ? middle : bar,
      {
        bold: lit !== null,
        fg: lit ?? Palette.rail,
      },
    );
  }
};

/**
 * Returns the row of a change its bracket points from, which is where a commit or a push still to
 * come is marked.
 */
const joinRow = (rows: number): number => Math.floor((rows - 1) / 2);

/**
 * Draws the lines of a lane that speaks for the whole change, from its top, or on the row the
 * bracket points from while it has one thing to say.
 */
const drawStack = (grid: Grid, ctx: FrameContext, rect: Rect, cells: readonly Cell[]): void => {
  const top = cells.length === 1 ? rect.y + joinRow(rect.h) : rect.y;
  cells.slice(0, rect.h).forEach((cell, index) => {
    grid.segments(rect.x, top + index, cellSegments(cell, ctx.display, rect.w), rect.w);
  });
};

/**
 * Draws what the commit came to beside the bracket the files run into, every line of it lit while
 * the commit is under way.
 */
const drawCommit = (
  grid: Grid,
  ctx: FrameContext,
  { w, x, y }: Pick<Rect, 'w' | 'x' | 'y'>,
  rows: number,
  { cells, change }: { cells: readonly Cell[]; change: ChangeTrail },
): void => {
  const last = cells.at(-1) ?? Later;
  const lit = litUp(change, ctx.display) ? FreshStyle[last.mark].fg : null;
  drawJoin(grid, { x: x - 6, y }, rows, lit);
  // The line that says how it ended is never the one that gives way.
  const shown = [...cells.slice(0, -1).slice(0, rows - 1), last];
  drawStack(
    grid,
    ctx,
    { h: rows, w, x, y },
    lit === null ? shown : shown.map(cell => ({ ...cell, at: ctx.display })),
  );
  if (lit !== null) {
    grid.segments(
      x,
      y - 1,
      [{ bold: true, fg: lit, text: `${plural(change.files.length, 'file')} ━▶ 1 commit` }],
      w,
    );
  }
};

type FileRow = ChangeCells['files'][number];

/**
 * Describes one row of a change: an agent's name over the files it wrote, or one of the files.
 */
type ChangeRow = { by: string[] } | { file: FileRow };

/**
 * Lists the rows of a change: each agent that wrote files of it over those files, with whoever took
 * one over after it. A change its own agent commits has one writer, whom its heading names already.
 */
const rowsOf = (files: readonly FileRow[], changeId: string): ChangeRow[] =>
  [...Map.groupBy(files, ({ trail }) => trail.author)].flatMap(([author, own]): ChangeRow[] => [
    ...(author === changeId
      ? []
      : [{ by: [...new Set([author, ...own.map(({ trail }) => trail.by)])] }]),
    ...own.map(file => ({ file })),
  ]);

/**
 * Builds the name of whoever wrote a file: the session itself, or one of its agents.
 */
const authorNamed = (ctx: FrameContext, id: string): Segment[] => {
  const node = lookup(ctx.state.tree.nodes, id);
  switch (node?.kind) {
    case 'agent':
    case 'skill':
    case 'step':
    case undefined: {
      const writer = writerOf(ctx.state, id);
      return writer === undefined
        ? []
        : markedName('agent', writer.role === '' ? writer.label.slice(2) : writer.role);
    }
    case 'session':
      return markedName('session', 'the session itself', {
        fg: developerColor(ctx.state, node.developer),
      });
  }
};

/**
 * Builds the agents of a row by name: the one that wrote its files, then who works on them since.
 */
const agentsNamed = (ctx: FrameContext, ids: readonly string[]): Segment[] =>
  ids.flatMap((id, index) => [
    { fg: Palette.muted, text: index === 0 ? '' : '  then ' },
    ...authorNamed(ctx, id),
  ]);

/**
 * Draws one change: each agent's files under its name, the one commit they join and its push.
 */
const drawChange = (
  grid: Grid,
  ctx: FrameContext,
  rect: Rect,
  lanes: readonly PlacedLane[],
  {
    cells,
    change,
    color,
    rows,
  }: { cells: ChangeCells; change: ChangeTrail; color: string; rows: readonly ChangeRow[] },
): void => {
  const nameW = Math.round(rect.w * FileShare) - 4;
  const commit = lanes.find(({ id }) => id === 'commit');
  for (let row = 0; row < rect.h; row += 1) {
    grid.put(rect.x, rect.y + row, '│', { fg: color });
  }
  rows.forEach((entry, row) => {
    const y = rect.y + row;
    if ('by' in entry) {
      grid.segments(
        rect.x + 2,
        y,
        agentsNamed(ctx, entry.by),
        (commit?.x ?? rect.x + rect.w) - rect.x - 10,
      );
      return;
    }
    grid.put(rect.x + 2, y, fit(entry.file.name, nameW), { fg: Palette.text });
    for (const { id, w, x } of lanes) {
      switch (id) {
        case 'commit':
        case 'push':
          break;
        case 'format':
        case 'gate':
        case 'judge':
        case 'stop':
        case 'written':
          grid.segments(x, y, cellSegments(entry.file.cells[id], ctx.display, w), w);
          break;
      }
    }
  });
  for (const { id, w, x } of lanes) {
    switch (id) {
      case 'commit':
        drawCommit(grid, ctx, { w, x, y: rect.y }, rect.h, { cells: cells.commit, change });
        break;
      case 'format':
      case 'gate':
      case 'judge':
      case 'stop':
      case 'written':
        break;
      case 'push':
        drawStack(grid, ctx, { h: rect.h, w, x, y: rect.y }, cells.push);
        break;
    }
  }
};

/**
 * Returns what a session's change is called: the session's own name where it is of its work, and
 * for a live session, which is named for its developer, the issue its agents build.
 */
const workName = (ctx: FrameContext, id: string, { developer, name }: TreeNode): string => {
  if (!name.endsWith('orchestrator')) {
    return name;
  }
  const change = lookup(ctx.state.activity.guardrails.trails, id);
  const pushedTo = change?.pushed?.pullRequest ?? null;
  const authors = new Set(change?.files.map(({ author }) => author));
  const issue =
    (pushedTo === null ? null : lookup(ctx.state.pullRequests, pushedTo)?.issue) ??
    ctx.state.agents.findLast(agent => authors.has(agent.id) && agent.issue !== null)?.issue ??
    issueAt(ctx.state, developer, change?.touched);
  return issue === null
    ? 'the session itself'
    : `#${issue} ${lookup(ctx.state.issues, issue)?.title ?? ''}`.trimEnd();
};

/**
 * Builds the name a change goes by: the session whose commit it is with the issue it builds, or the
 * agent that commits it itself.
 */
const changeName = (ctx: FrameContext, id: string, style: Style = {}): Segment[] => {
  const node = lookup(ctx.state.tree.nodes, id);
  const writer = writerOf(ctx.state, id);
  switch (node?.kind) {
    case 'agent':
    case 'skill':
    case 'step':
    case undefined:
      return writer === undefined ? [] : writerName(ctx.state, writer, style);
    case 'session':
      return markedName('session', workName(ctx, id, node), {
        fg: developerColor(ctx.state, node.developer),
        ...style,
      });
  }
};

const laneCell = (cells: ChangeCells, id: LaneId): Cell => {
  switch (id) {
    case 'commit':
      return cells.commit.at(-1) ?? Later;
    case 'format':
    case 'gate':
    case 'judge':
    case 'stop':
    case 'written':
      return loudest(cells.files.map(file => file.cells[id]));
    case 'push':
      return cells.push.findLast(isTold) ?? Later;
  }
};

/**
 * Draws a change on one row, each lane saying the most it has to.
 */
const drawSummary = (
  grid: Grid,
  ctx: FrameContext,
  rect: Rect,
  lanes: readonly PlacedLane[],
  { change, id: changeId, isLast, login }: Change & { isLast: boolean },
): void => {
  grid.segments(
    rect.x,
    rect.y,
    [
      { fg: developerColor(ctx.state, login), text: isLast ? '└ ' : '├ ' },
      ...changeName(ctx, changeId, { bold: false, fg: Palette.muted }),
    ],
    Math.round(rect.w * FileShare) - 2,
  );
  const cells = cellsOf(ctx, change, changeId);
  for (const { id, w, x } of lanes) {
    grid.segments(x, rect.y, cellSegments(laneCell(cells, id), ctx.display, w), w);
  }
};

/**
 * Builds who the doc blocks a change owes are with: the agent that left them, as code agents write
 * none, then the prose writer that settles them.
 */
const docThread = (ctx: FrameContext, { by, now, settledBy }: Owed): Segment[] => {
  const who = settledBy ?? by;
  // Nothing owed and nobody named as settling it says no more than the count does.
  return who === null || (now === 0 && settledBy === null)
    ? []
    : [
        {
          fg: Palette.muted,
          text:
            settledBy === null ? '  left by ' : now > 0 ? '  being written by ' : '  written by ',
        },
        ...agentsNamed(ctx, [who]),
      ];
};

/**
 * Draws what a change still owes before its commit can land: the findings to settle, and the doc
 * blocks with whoever they wait on.
 */
const drawLedgers = (
  grid: Grid,
  ctx: FrameContext,
  { w, x, y }: Pick<Rect, 'w' | 'x' | 'y'>,
  caught: readonly FindingRow[],
  docs: Owed | undefined,
): void => {
  grid.segments(
    x,
    y,
    [
      ...counter('to settle', caught.filter(({ fixed }) => fixed === null).length, caught.length),
      ...(docs === undefined
        ? []
        : [
            { text: '   ' },
            ...counter('doc blocks owed', docs.now, docs.peak),
            ...docThread(ctx, docs),
          ]),
    ],
    w,
  );
};

/**
 * Defines how many columns a plan is read in, so the whole of one fits a developer's band.
 */
const PlanColumns = 3;

/**
 * Draws a developer's plan in columns, read down the left one first, with what its last revision
 * changed in green.
 */
const drawPlan = (
  grid: Grid,
  rect: Rect,
  lines: Guardrails['plans'][string]['lines'],
  color: string,
): void => {
  const w = Math.floor(rect.w / PlanColumns);
  lines.slice(0, Math.max(0, rect.h) * PlanColumns).forEach(({ isChanged, text }, index) => {
    grid.segments(
      rect.x + Math.floor(index / rect.h) * w,
      rect.y + (index % rect.h),
      [
        { fg: color, text: index < rect.h ? '│ ' : '  ' },
        { fg: isChanged ? Palette.green : Palette.muted, text: fit(text, w - 4) },
      ],
      w,
    );
  });
};

/**
 * Tells whether a developer's session has ended its turn, which is when a live plan waits for them.
 */
const isIdle = (ctx: FrameContext, login: string): boolean => {
  switch (lookup(ctx.state.tree.nodes, rootAt(ctx.state.tree, login) ?? '')?.state) {
    case 'done':
    case 'failed':
    case 'held':
    case 'retrying':
    case 'running':
    case undefined:
      return false;
    case 'queued':
      return true;
  }
};

/**
 * Draws one developer's band: each change under way beneath the session or the agent it belongs to,
 * then the finished ones on a row each.
 */
const drawFleet = (
  grid: Grid,
  ctx: FrameContext,
  rect: Rect,
  lanes: readonly PlacedLane[],
  fleet: Fleet,
): void => {
  const color = developerColor(ctx.state, fleet.login);
  const name: Segment[] = [
    { bold: true, fg: color, text: `■ ${developerName(ctx.state, fleet.login).toUpperCase()}  ` },
  ];
  if (fleet.open.length === 0) {
    const builders = ctx.state.agents.filter(
      ({ developer, finished, type }) =>
        developer === fleet.login && finished === null && isBuilder(type),
    );
    const plan = lookup(ctx.state.activity.guardrails.plans, fleet.login);
    const isWaiting =
      plan !== undefined &&
      (waiting(ctx.state.tree, plan.id) || (ctx.isRealTime === true && isIdle(ctx, fleet.login)));
    grid.segments(
      rect.x,
      rect.y,
      [
        ...name,
        isWaiting
          ? { bold: true, fg: Palette.amber, text: '⏸ no code before this plan is approved' }
          : {
              fg: Palette.muted,
              text:
                builders.length > 0
                  ? 'the plan is approved, and each agent reads its rules before it writes'
                  : 'no code yet: the plan comes first',
            },
      ],
      rect.w,
    );
    builders.slice(0, rect.h - 1).forEach(({ id }, index) => {
      grid.segments(rect.x, rect.y + 1 + index, [
        { fg: color, text: '│ ' },
        ...authorNamed(ctx, id),
        { bold: true, fg: Palette.amber, text: `  ${spinner(ctx.display)} reading` },
      ]);
    });
    if (plan !== undefined) {
      const top = 1 + builders.length;
      drawPlan(grid, { ...rect, h: rect.h - top - 1, y: rect.y + top }, plan.lines, color);
    }
    return;
  }
  let used = 0;
  const summed: Change[] = [];
  fleet.open.forEach((entry, index) => {
    const docs = fleet.owed['doc-blocks'];
    // Told as settled before anything was owed, it is nothing to show.
    const owed = docs?.change === entry.id && docs.peak > 0 ? docs : undefined;
    const cells = cellsOf(ctx, entry.change, entry.id, owed);
    const room = rect.h - used - 1;
    const named = rowsOf(cells.files, entry.id);
    // With too few rows for the names, the files alone stay, the ones touched last.
    const rows =
      named.length <= room ? named : cells.files.slice(-Math.max(1, room)).map(file => ({ file }));
    const h = Math.max(CommitRows, rows.length);
    if (index > 0 && h > room) {
      summed.push(entry);
      return;
    }
    const from = lanes.find(lane => lane.id === 'written')?.x ?? rect.x;
    grid.segments(
      rect.x,
      rect.y + used,
      [...(index === 0 ? name : [{ fg: color, text: '│ ' }]), ...changeName(ctx, entry.id)],
      from - rect.x - 2,
    );
    // The heading over the commit's own lane is the bracket's.
    const to = lanes.find(lane => lane.id === 'commit')?.x ?? rect.x + rect.w;
    drawLedgers(
      grid,
      ctx,
      { w: to - from - 2, x: from, y: rect.y + used },
      findingsOn(ctx, entry.change, entry.id),
      owed,
    );
    drawChange(grid, ctx, { ...rect, h, y: rect.y + used + 1 }, lanes, {
      cells,
      change: entry.change,
      color,
      rows,
    });
    used += h + 1;
  });
  [...summed, ...fleet.past]
    .slice(0, Math.max(0, rect.h - used))
    .forEach((entry, index, { length }) => {
      drawSummary(grid, ctx, { ...rect, y: rect.y + used + index }, lanes, {
        ...entry,
        isLast: index === length - 1,
      });
    });
};

/**
 * Returns how many guardrails are at work in each lane now.
 */
const firingIn = (ctx: FrameContext, fleets: readonly Fleet[]): Record<LaneId, number> => {
  const all = fleets.flatMap(({ open }) => open).map(({ change, id }) => cellsOf(ctx, change, id));
  const count = (cells: readonly Cell[]): number => cells.filter(isFiring).length;

  const onFiles = (id: FileLane): number =>
    count(all.flatMap(({ files }) => files.map(({ cells }) => cells[id])));
  return {
    commit: count(all.flatMap(({ commit }) => commit.slice(-1))),
    format: onFiles('format'),
    gate: onFiles('gate'),
    judge: onFiles('judge'),
    push: count(all.flatMap(({ push }) => push)),
    stop: onFiles('stop'),
    written: onFiles('written'),
  };
};

const NoteColor = {
  bad: Palette.red,
  good: Palette.green,
  info: Palette.text,
  warn: Palette.amber,
} as const satisfies Record<NoteTone, string>;

const heading = (text: string): Segment => ({ bold: true, fg: Palette.title, text });

/**
 * Draws the newest things any guardrail did, with how long ago, so something on the panel moves
 * every second.
 */
const drawNotes = (grid: Grid, ctx: FrameContext, rect: Rect, logins: readonly string[]): void => {
  grid.segments(rect.x, rect.y, [heading('JUST HAPPENED')]);
  ctx.state.activity.guardrails.notes
    .flatMap(entry => {
      const login = ownerOf(ctx.state, entry);
      return login !== null && logins.includes(login) ? [{ entry, login }] : [];
    })
    .slice(0, rect.h - 1)
    .forEach(({ entry, login }, index) => {
      const age = ctx.display - entry.display;
      grid.segments(
        rect.x,
        rect.y + 1 + index,
        [
          { fg: Palette.muted, text: `${span(age).padStart(5)} ago ` },
          { fg: developerColor(ctx.state, login), text: '■ ' },
          {
            bold: age < FreshSeconds,
            fg: age < FreshSeconds ? NoteColor[entry.tone] : Palette.muted,
            text: entry.text,
          },
        ],
        rect.w,
      );
    });
};

/**
 * Defines how a moment reads after the number of findings caught there.
 */
const CaughtAt = {
  'after-write': 'by the judge',
  ci: 'in CI',
  commit: 'at commit',
  push: 'at push',
  stop: 'at stop',
  'write-gate': 'at the gate',
} as const satisfies Record<(typeof CodeStages)[number], string>;

const FixedBy = {
  agent: 'fixed by the agent',
  autofix: 'fixed by autofix',
  dismissed: 'dismissed',
  formatter: 'formatted',
} as const satisfies Record<NonNullable<FindingRow['fixed']>['by'], string>;

/**
 * Describes one thing caught: what caught it, its words, and how it ended or that it has not.
 */
interface Catch {
  at: number;
  by: string;
  ending: string;
  isFixed: boolean;
  isOpen: boolean;
  login: null | string;
  text: string;
}

const CommentEnding = {
  declined: 'declined',
  fixed: 'fixed by the agent',
  open: 'being answered',
} as const satisfies Record<ThreadOutcome, string>;

/**
 * Lists what the reviews of a live run raised. A simulated run's checks catch plenty by themselves.
 */
const reviewCatches = (ctx: FrameContext): Catch[] =>
  ctx.isRealTime === true
    ? ctx.state.activity.reviewCards.flatMap(({ postedDisplay, pullRequest, threads }) =>
        threads.map(
          ({ body, outcome }): Catch => ({
            at: postedDisplay,
            by: 'the review',
            ending: CommentEnding[outcome ?? 'open'],
            isFixed: outcome !== null,
            isOpen: outcome === null,
            login: ownerOf(ctx.state, { agentId: null, pullRequest }),
            text: body,
          }),
        ),
      )
    : [];

/**
 * Draws what the checks and the reviews caught in the run, the open ones first.
 */
const drawCaught = (grid: Grid, ctx: FrameContext, rect: Rect, logins: readonly string[]): void => {
  const isShown = (login: null | string): boolean => login !== null && logins.includes(login);
  const findings = Object.values(ctx.state.activity.findings).filter(finding =>
    isShown(ownerOf(ctx.state, finding)),
  );
  const reviewed = reviewCatches(ctx).filter(({ login }) => isShown(login));
  const byStage = tally(findings.map(({ stage }) => stage));
  const caught = [
    ...findings.map(
      (finding): Catch => ({
        at: finding.raisedDisplay,
        by: isJudged(finding) ? 'the judge' : ToolName[finding.tool],
        ending: finding.fixed === null ? 'being fixed' : FixedBy[finding.fixed.by],
        isFixed: isFixed(finding),
        isOpen: finding.fixed === null,
        login: ownerOf(ctx.state, finding),
        text: finding.message,
      }),
    ),
    ...reviewed,
  ].sort((a, b) => Number(b.isOpen) - Number(a.isOpen) || b.at - a.at);
  grid.segments(
    rect.x,
    rect.y,
    [
      heading('CAUGHT SO FAR  '),
      { bold: true, fg: Palette.text, text: `${caught.length}  ` },
      {
        fg: Palette.muted,
        text: [
          ...CodeStages.flatMap(stage =>
            byStage[stage] === undefined ? [] : [`${byStage[stage]} ${CaughtAt[stage]}`],
          ),
          ...(reviewed.length === 0 ? [] : [`${reviewed.length} in review`]),
        ].join(', '),
      },
    ],
    rect.w,
  );
  caught.slice(0, rect.h - 1).forEach((entry, index) => {
    const mark = GuardMarks[entry.isOpen ? 'finding' : entry.isFixed ? 'fixed' : 'clean'];
    const parts: Segment[] = [
      { fg: developerColor(ctx.state, entry.login ?? ''), text: '■ ' },
      { ...mark.style, text: `${mark.icon} ` },
      { fg: Palette.muted, text: `${entry.by}: ` },
    ];
    grid.segments(
      rect.x,
      rect.y + 1 + index,
      [
        ...parts,
        {
          fg: entry.isOpen ? Palette.red : Palette.muted,
          text: fit(entry.text, rect.w - segmentsWidth(parts) - entry.ending.length - 2),
        },
        {
          fg: entry.isOpen ? Palette.amber : entry.isFixed ? Palette.green : Palette.muted,
          text: `  ${entry.ending}`,
        },
      ],
      rect.w,
    );
  });
};

const DiffColor: Partial<Record<string, string>> = { '+': Palette.green, '-': Palette.red };

/**
 * Draws the lines each developer's last write changed, where the log carries them, the newest
 * first.
 */
const drawLatest = (grid: Grid, ctx: FrameContext, rect: Rect, fleets: readonly Fleet[]): void => {
  const writes = fleets
    .flatMap(({ login, open, past }) =>
      [...open, ...past]
        .flatMap(({ change }) => change.files.map(file => ({ file, login })))
        .filter(({ file }) => file.excerpt.length > 0)
        .sort((a, b) => (b.file.written?.display ?? 0) - (a.file.written?.display ?? 0))
        .slice(0, 1),
    )
    .sort((a, b) => (b.file.written?.display ?? 0) - (a.file.written?.display ?? 0));
  grid.segments(rect.x, rect.y, [heading('THE LATEST CHANGES')]);
  let y = rect.y + 1;
  const end = rect.y + rect.h;
  writes.forEach(({ file, login }, index) => {
    // The rows are shared out, and what the first leaves over goes to the next.
    const share = Math.floor((end - y) / (writes.length - index));
    if (share < 2) {
      return;
    }
    grid.segments(
      rect.x,
      y,
      [
        { fg: developerColor(ctx.state, login), text: '■ ' },
        { bold: true, fg: Palette.text, text: baseName(file.file) },
        { fg: Palette.muted, text: ' by ' },
        ...authorNamed(ctx, file.by),
      ],
      rect.w,
    );
    const lines = file.excerpt.slice(0, share - 1);
    lines.forEach((line, row) => {
      grid.put(rect.x + 2, y + 1 + row, fit(line, rect.w - 2), {
        fg: DiffColor[line.slice(0, 1)] ?? Palette.muted,
      });
    });
    y += lines.length + 1;
  });
};

/**
 * Draws the guardrails at work: a lane for each moment a change is checked, a row for each file
 * under way beneath the agent that wrote it, both developers at once, and under them what just
 * happened, what was caught and the code last written.
 */
export const drawGuardrails = (grid: Grid, ctx: FrameContext, rect: Rect): void => {
  const fleets = fleetsOf(ctx);
  const lanes = placed(lanesOf(ctx), rect);
  const firing = firingIn(ctx, fleets);
  for (const { id, title, w, what, x } of lanes) {
    const isAtWork = firing[id] > 0;
    grid.segments(
      x,
      rect.y,
      [
        { bold: true, fg: isAtWork ? Palette.amber : Palette.muted, text: title },
        {
          bold: true,
          fg: Palette.amber,
          text: isAtWork ? ` ${spinner(ctx.display)}${firing[id]}` : '',
        },
      ],
      w,
    );
    grid.put(x, rect.y + 1, fit(what, w), { fg: Palette.muted });
  }
  const bandH = Math.min(
    fleets.length > 1 && !isOpen(ctx.desk) ? BandRows : rect.h,
    Math.floor(
      (rect.h - 2 - (isOpen(ctx.desk) ? OpenFeedRows : FeedRows)) / Math.max(1, fleets.length),
    ),
  );
  const feedH = rect.h - 2 - bandH * fleets.length;
  fleets.forEach((fleet, index) => {
    drawFleet(grid, ctx, { ...rect, h: bandH, y: rect.y + 2 + index * bandH }, lanes, fleet);
  });
  const logins = fleets.map(({ login }) => login);
  const gap = 3;
  const third = Math.floor((rect.w - 2 * gap) / 3);
  const feeds: Rect = { ...rect, h: feedH, w: third, y: rect.y + rect.h - feedH };
  drawNotes(grid, ctx, feeds, logins);
  drawCaught(grid, ctx, { ...feeds, x: rect.x + third + gap }, logins);
  drawLatest(grid, ctx, { ...feeds, x: rect.x + 2 * (third + gap) }, fleets);
};

/**
 * Draws how many guardrails are at work and what each mark means, set into the panel's top edge
 * after its title.
 */
export const drawGuardLegend = (
  grid: Grid,
  ctx: FrameContext,
  { w, x, y }: Pick<Rect, 'w' | 'x' | 'y'>,
): void => {
  const count = Object.values(firingIn(ctx, fleetsOf(ctx))).reduce((sum, value) => sum + value, 0);
  grid.segments(
    x,
    y,
    count > 0
      ? [{ bold: true, fg: Palette.amber, text: ` ${count} at work right now ` }]
      : [{ fg: Palette.muted, text: ' quiet ' }],
    w,
  );
  const legend: Segment[] = [{ text: ' ' }, ...guardLegend(), { text: ' ' }];
  grid.segments(x + w - segmentsWidth(legend), y, legend);
};
