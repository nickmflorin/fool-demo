import type { FindingRow } from '../activity.ts';
import type { ChangeTrail, NoteTone, Owed } from '../guardrails.ts';
import type { FrameContext } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment, Style } from './grid.ts';
import type { Cell, ChangeCells, FileLane } from './guard-cells.ts';
import type { GuardMark } from './marks.ts';
import type { Writer } from './writers.ts';

import { ToolName } from '../activity.ts';
import { CodeStages } from '../events.ts';
import { lookup } from '../lookup.ts';
import { tally } from '../outcome.ts';
import { baseName, plural } from '../words.ts';

import { segmentsWidth } from './chrome.ts';
import { fit } from './grid.ts';
import { cellsOf, findingsOn, isFiring, isJudged, isTold, Later, loudest } from './guard-cells.ts';
import { guardLegend, GuardMarks } from './marks.ts';
import { developerColor, developerName, Palette, span } from './theme.ts';
import { spinner, treeDeveloper, treeTab } from './tree.ts';
import { ownerOf, writerName, writersOf } from './writers.ts';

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
 * Defines the fewest rows a change takes, so its commit has room to say what it settled: all of it
 * where one agent writes, and how it ended where several share the band.
 */
const CommitRows = { alone: 4, shared: 3 } as const;

/**
 * Returns how many rows the feeds under the lanes take, their heading included.
 */
const feedRows = (h: number): 6 | 7 => (h >= 26 ? 7 : 6);

const cellSegments = ({ at, mark, text }: Cell, display: number, w: number): Segment[] => {
  const style = display - at < FreshSeconds ? FreshStyle[mark] : GuardMarks[mark].style;
  return [
    { ...style, text: GuardMarks[mark].icon || spinner(display) },
    { ...style, text: ` ${fit(text, w - 2)}` },
  ];
};

interface Change {
  change: ChangeTrail;
  writer: Writer;
}

/**
 * Describes one developer's changes: those under way, the longest at work first so no row hops, and
 * the finished ones, newest first.
 */
interface Fleet {
  login: string;
  open: Change[];
  owed: Partial<Record<'doc-blocks' | 'findings', Owed>>;
  past: Change[];
}

const fleetsOf = (ctx: FrameContext): Fleet[] => {
  const picked = treeDeveloper(ctx.state, treeTab(ctx));
  const changes = writersOf(ctx.state)
    .flatMap((writer): Change[] => {
      const change = lookup(ctx.state.activity.guardrails.trails, writer.id);
      return change === undefined || change.files.length === 0 ? [] : [{ change, writer }];
    })
    .sort((a, b) => b.change.touched - a.change.touched);
  return ctx.state.tree.developers
    .filter(({ login }) => picked === null || login === picked)
    .map(({ login }) => {
      const own = changes.filter(({ writer }) => writer.developer === login);
      const atWork = own
        .filter(
          ({ change, writer }) => !writer.isOver || ctx.display - change.touched < LandedSeconds,
        )
        .sort((a, b) => a.change.started - b.change.started);
      const open = atWork.length > 0 ? atWork : own.slice(0, 1);
      return {
        login,
        open,
        owed: lookup(ctx.state.activity.guardrails.owed, login) ?? {},
        past: own.filter(entry => !open.includes(entry)),
      };
    });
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
        return ctx.isRealTime !== true || files.some(({ judge }) => judge !== null);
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

/**
 * Draws one change under its writer's name: a row a file, the commit they join and its push.
 */
const drawChange = (
  grid: Grid,
  ctx: FrameContext,
  rect: Rect,
  lanes: readonly PlacedLane[],
  { cells, change, color }: { cells: ChangeCells; change: ChangeTrail; color: string },
): void => {
  const nameW = Math.round(rect.w * FileShare) - 4;
  // A change with more files than rows keeps the ones touched last.
  const files = cells.files.slice(-rect.h);
  for (let row = 0; row < rect.h; row += 1) {
    grid.put(rect.x, rect.y + row, '│', { fg: color });
    const name = files.at(row)?.name;
    if (row < files.length && name !== undefined) {
      grid.put(rect.x + 2, rect.y + row, fit(name, nameW), { fg: Palette.text });
    }
  }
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
        files.forEach((file, row) => {
          grid.segments(x, rect.y + row, cellSegments(file.cells[id], ctx.display, w), w);
        });
        break;
      case 'push':
        drawStack(grid, ctx, { h: rect.h, w, x, y: rect.y }, cells.push);
        break;
    }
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
  { change, isLast, writer }: Change & { isLast: boolean },
): void => {
  grid.segments(
    rect.x,
    rect.y,
    [
      { fg: developerColor(ctx.state, writer.developer), text: isLast ? '└ ' : '├ ' },
      ...writerName(ctx.state, writer, { bold: false, fg: Palette.muted }),
    ],
    Math.round(rect.w * FileShare) - 2,
  );
  const cells = cellsOf(ctx, change, writer.id);
  for (const { id, w, x } of lanes) {
    grid.segments(x, rect.y, cellSegments(laneCell(cells, id), ctx.display, w), w);
  }
};

/**
 * Draws what a developer still owes before a commit can land: the findings to settle and the doc
 * blocks to write.
 */
const drawLedgers = (
  grid: Grid,
  { w, x, y }: Pick<Rect, 'w' | 'x' | 'y'>,
  { 'doc-blocks': docs, findings }: Fleet['owed'],
  caught: readonly FindingRow[],
): void => {
  grid.segments(
    x,
    y,
    [
      ...counter(
        'to settle',
        findings?.now ?? caught.filter(({ fixed }) => fixed === null).length,
        findings?.peak ?? caught.length,
      ),
      ...(docs === undefined
        ? []
        : [{ text: '   ' }, ...counter('doc blocks owed', docs.now, docs.peak)]),
    ],
    w,
  );
};

/**
 * Draws one developer's band: each change under way beneath the name of the agent writing it, then
 * the finished ones on a row each.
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
    grid.segments(rect.x, rect.y, [
      ...name,
      { fg: Palette.muted, text: 'no code yet: the agents are still reading' },
    ]);
    return;
  }
  let used = 0;
  const summed: Change[] = [];
  const fewest = fleet.open.length > 1 ? CommitRows.shared : CommitRows.alone;
  fleet.open.forEach(({ change, writer }, index) => {
    const h = Math.min(rect.h - used - 1, Math.max(fewest, change.files.length));
    if (index > 0 && h < fewest) {
      summed.push({ change, writer });
      return;
    }
    grid.segments(rect.x, rect.y + used, [
      ...(index === 0 ? name : [{ fg: color, text: '│ ' }]),
      ...writerName(ctx.state, writer),
    ]);
    const ledger = lanes.find(({ title }) => title === 'BACKGROUND JUDGE') ?? lanes.at(2);
    if (index === 0 && ledger !== undefined) {
      drawLedgers(
        grid,
        { w: rect.w, x: ledger.x, y: rect.y + used },
        fleet.owed,
        findingsOn(ctx, change, writer.id),
      );
    }
    drawChange(grid, ctx, { ...rect, h, y: rect.y + used + 1 }, lanes, {
      cells: cellsOf(ctx, change, writer.id, index === 0 ? fleet.owed['doc-blocks'] : undefined),
      change,
      color,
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
  const all = fleets
    .flatMap(({ open }) => open)
    .map(({ change, writer }) => cellsOf(ctx, change, writer.id));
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
  formatter: 'formatted',
} as const satisfies Record<NonNullable<FindingRow['fixed']>['by'], string>;

/**
 * Draws what the checks caught in the run, the open ones first.
 */
const drawCaught = (grid: Grid, ctx: FrameContext, rect: Rect, logins: readonly string[]): void => {
  const caught = Object.values(ctx.state.activity.findings)
    .sort(
      (a, b) =>
        Number(a.fixed !== null) - Number(b.fixed !== null) || b.raisedDisplay - a.raisedDisplay,
    )
    .flatMap(finding => {
      const login = ownerOf(ctx.state, finding);
      return login !== null && logins.includes(login) ? [{ finding, login }] : [];
    });
  const byStage = tally(caught.map(({ finding }) => finding.stage));
  grid.segments(
    rect.x,
    rect.y,
    [
      heading('CAUGHT SO FAR  '),
      { bold: true, fg: Palette.text, text: `${caught.length}  ` },
      {
        fg: Palette.muted,
        text: CodeStages.flatMap(stage =>
          byStage[stage] === undefined ? [] : [`${byStage[stage]} ${CaughtAt[stage]}`],
        ).join(', '),
      },
    ],
    rect.w,
  );
  caught.slice(0, rect.h - 1).forEach(({ finding, login }, index) => {
    const isOpen = finding.fixed === null;
    const ending = finding.fixed === null ? 'being fixed' : FixedBy[finding.fixed.by];
    const mark = GuardMarks[isOpen ? 'finding' : 'fixed'];
    const parts: Segment[] = [
      { fg: developerColor(ctx.state, login), text: '■ ' },
      { ...mark.style, text: `${mark.icon} ` },
      {
        fg: Palette.muted,
        text: `${isJudged(finding) ? 'the judge' : ToolName[finding.tool]}: `,
      },
    ];
    grid.segments(
      rect.x,
      rect.y + 1 + index,
      [
        ...parts,
        {
          fg: isOpen ? Palette.red : Palette.muted,
          text: fit(finding.message, rect.w - segmentsWidth(parts) - ending.length - 2),
        },
        { fg: isOpen ? Palette.amber : Palette.green, text: `  ${ending}` },
      ],
      rect.w,
    );
  });
};

const DiffColor: Partial<Record<string, string>> = { '+': Palette.green, '-': Palette.red };

/**
 * Draws the lines the last write changed, where the log carries them.
 */
const drawLatest = (grid: Grid, ctx: FrameContext, rect: Rect, fleets: readonly Fleet[]): void => {
  const write = fleets
    .flatMap(({ login, open }) =>
      open.flatMap(({ change }) => change.files.map(file => ({ file, login }))),
    )
    .filter(({ file }) => file.excerpt.length > 0)
    .sort((a, b) => (b.file.written?.display ?? 0) - (a.file.written?.display ?? 0))
    .at(0);
  grid.segments(
    rect.x,
    rect.y,
    [
      heading('THE LATEST CHANGE  '),
      ...(write === undefined
        ? []
        : [
            { fg: developerColor(ctx.state, write.login), text: '■ ' },
            { bold: true, fg: Palette.text, text: baseName(write.file.file) },
          ]),
    ],
    rect.w,
  );
  write?.file.excerpt.slice(0, rect.h - 1).forEach((line, index) => {
    grid.put(rect.x, rect.y + 1 + index, fit(line, rect.w), {
      fg: DiffColor[line.slice(0, 1)] ?? Palette.muted,
    });
  });
};

/**
 * Draws the guardrails at work: a lane for each moment a change is checked, a row for each file
 * under way beneath the agent writing it, both developers at once, and under them what just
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
  const feedH = feedRows(rect.h);
  const bandH = Math.floor((rect.h - 2 - feedH) / Math.max(1, fleets.length));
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
