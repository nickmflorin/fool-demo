import type { SkillVisit } from '../flow.ts';
import type { SkillId } from '../skills.ts';
import type { FrameContext } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment, Style } from './grid.ts';
import type { MarkedKind } from './marks.ts';

import { skillVisits } from '../flow.ts';
import { lookup } from '../lookup.ts';
import { isSettled } from '../outcome.ts';
import { SkillNodes } from '../skills.ts';
import { plainTitle } from '../words.ts';

import { fit, width } from './grid.ts';
import { KindMarks, markedName } from './marks.ts';
import { developerColor, easeInOut, Palette, span } from './theme.ts';
import { shownName } from './tree.ts';

/**
 * Defines how many seconds a dot takes to travel from one skill to the next.
 */
const TravelSeconds = 1.1;

/**
 * Defines how many seconds finished work stays at the skill it ended in.
 */
const LingerSeconds = 1.5;

const PerRow = SkillNodes.length / 2;

/**
 * Defines the rows of a stage's box in the grid: its name set into the frame, over two rows for the
 * work there now and the agents on it, or for who works there and what they do while nothing is.
 */
const BoxRows = 4;

/**
 * Defines what each stage is, for its mark: a skill, or the session working with its agents.
 */
const StageKind = {
  'docs-writing-plan': 'skill',
  implementation: 'session',
  'issue-planning': 'skill',
  'pr-addressing': 'skill',
  'pr-fixing-ci': 'skill',
  'pr-merging': 'skill',
  'pr-rebasing': 'skill',
  'pr-reviewing': 'skill',
  'pr-self-reviewing': 'skill',
  'pr-watching-ci': 'skill',
} as const satisfies Record<SkillId, MarkedKind>;

interface Point {
  x: number;
  y: number;
}

interface Geometry {
  boxes: Rect[];
  /**
   * The point each box gives the rail the dots travel along, the row between the two rows of
   * boxes, so a dot on its way never crosses one at work.
   */
  rail: Point[];
}

const indexOf = (id: SkillId): number => SkillNodes.findIndex(node => node.id === id);

/**
 * Splits the height between the two rows of boxes: half each, unless one has more to list than half
 * and the other has rows to spare.
 */
const splitRows = (total: number, [first, second]: readonly [number, number]): [number, number] => {
  const half = Math.floor(total / 2);
  if (first > half) {
    const h = Math.min(first, Math.max(half, total - second));
    return [h, total - h];
  }
  const h = second > half ? Math.min(second, Math.max(half, total - first)) : half;
  return [total - h, h];
};

/**
 * Lays the skills out as two rows of boxes, the second running back under the first. `wanted` is
 * the rows each row of boxes would fill with what went through it.
 */
const geometry = (rect: Rect, wanted: readonly [number, number]): Geometry => {
  const gap = 4;
  const boxW = Math.max(8, Math.floor((rect.w - (PerRow - 1) * gap) / PerRow));
  // Opened full screen, the boxes take the height and list what went through each of them.
  const [topH, bottomH] =
    rect.h - 5 > 2 * BoxRows + 1 ? splitRows(rect.h - 5, wanted) : [BoxRows, BoxRows];
  const between = Math.max(1, Math.min(5, rect.h - topH - bottomH));
  const y = rect.y + Math.max(0, Math.floor((rect.h - topH - bottomH - between) / 2));
  const boxes = SkillNodes.map((_node, index): Rect => {
    const top = index < PerRow;
    const column = top ? index : SkillNodes.length - 1 - index;
    return {
      h: top ? topH : bottomH,
      w: boxW,
      x: rect.x + column * (boxW + gap),
      y: top ? y : y + topH + between,
    };
  });
  return {
    boxes,
    rail: boxes.map(box => ({
      x: box.x + Math.floor(box.w / 2),
      y: y + topH + Math.floor(between / 2),
    })),
  };
};

interface Leg {
  end: Point;
  length: number;
  start: Point;
}

const legsBetween = (geo: Geometry, from: number, to: number): Leg[] => {
  const points = from <= to ? geo.rail.slice(from, to + 1) : geo.rail.slice(to, from + 1).reverse();
  return points.slice(1).map((end, index) => {
    const start = points[index] ?? end;
    return { end, length: Math.abs(end.x - start.x) + Math.abs(end.y - start.y), start };
  });
};

/**
 * Finds the point a number of cells along a path.
 */
const pointAt = (legs: readonly Leg[], cells: number): Point => {
  let left = Math.max(0, cells);
  for (const { end, length, start } of legs) {
    if (left <= length) {
      const part = length === 0 ? 0 : left / length;
      return {
        x: Math.round(start.x + (end.x - start.x) * part),
        y: Math.round(start.y + (end.y - start.y) * part),
      };
    }
    left -= length;
  }
  return legs.at(-1)?.end ?? { x: 0, y: 0 };
};

const drawEdges = (grid: Grid, geo: Geometry, busy: ReadonlySet<SkillId>): void => {
  SkillNodes.slice(0, -1).forEach((node, index) => {
    const a = geo.boxes.at(index);
    const b = geo.boxes.at(index + 1);
    const next = SkillNodes.at(index + 1);
    const rail = geo.rail.at(index);
    if (a === undefined || b === undefined || next === undefined || rail === undefined) {
      return;
    }
    const style: Style = {
      fg: busy.has(node.id) && busy.has(next.id) ? Palette.text : Palette.rail,
    };
    if (a.x === b.x) {
      for (let row = a.y + a.h; row < b.y; row += 1) {
        grid.put(rail.x, row, row === b.y - 1 ? '▼' : '│', style);
      }
    } else if (a.x < b.x) {
      grid.put(a.x + a.w, a.y + 1, `${'─'.repeat(b.x - a.x - a.w - 1)}▶`, style);
    } else {
      grid.put(b.x + b.w, b.y + 1, `◀${'─'.repeat(a.x - b.x - b.w - 1)}`, style);
    }
  });
};

/**
 * Returns when a piece of work reaches its skill's box. A finished run stands still, so everything
 * on its way has arrived.
 */
const arrivedAt = (ctx: FrameContext, visit: SkillVisit): number =>
  visit.from === null || isSettled(ctx.state) ? visit.arrived : visit.arrived + TravelSeconds;

/**
 * Builds the mark and the number one piece of work goes by in a box.
 */
const visitMarks = (ctx: FrameContext, { developer, ended, label }: SkillVisit): Segment[] => [
  {
    bold: true,
    fg: ended === null ? developerColor(ctx.state, developer) : Palette.faint,
    text: '■',
  },
  { fg: ended === null ? Palette.text : Palette.faint, text: label === '' ? '' : ` ${label}` },
  { text: '  ' },
];

const segmentsWidth = (parts: readonly Segment[]): number =>
  parts.reduce((sum, part) => sum + width(part.text), 0);

/**
 * Builds the names of the agents on a visit, the first one and how many more there are, or the
 * session that works there alone.
 */
const agentNames = (
  ctx: FrameContext,
  { agents, developer, ended }: Pick<SkillVisit, 'agents' | 'developer' | 'ended'>,
  room: number,
): Segment[] => {
  const more = agents.length > 1 ? ` +${agents.length - 1}` : '';
  return agents.length === 0
    ? ended === null
      ? markedName('session', fit('the session', room - 2).trimEnd(), {
          bold: false,
          fg: developerColor(ctx.state, developer),
        })
      : []
    : [
        ...agents.slice(0, 1).flatMap((agent): Segment[] => [
          { ...KindMarks.agent.style, text: `${KindMarks.agent.icon} ` },
          { fg: Palette.text, text: fit(shownName(agent), room - 2 - more.length).trimEnd() },
        ]),
        { fg: Palette.muted, text: more },
      ];
};

/**
 * Draws one piece of work in a box with the agents on it. Alone there it has both rows, so a second
 * agent is named rather than counted.
 */
const drawVisit = (
  grid: Grid,
  ctx: FrameContext,
  { w, x, y }: Pick<Rect, 'w' | 'x' | 'y'>,
  visit: SkillVisit,
  isAlone: boolean,
): void => {
  const marks = visitMarks(ctx, visit);
  const lead = segmentsWidth(marks);
  grid.segments(x, y, marks, w);
  (isAlone && visit.agents.length === 2
    ? visit.agents.map(agent => [agent])
    : [visit.agents]
  ).forEach((agents, row) => {
    grid.segments(x + lead, y + row, agentNames(ctx, { ...visit, agents }, w - lead), w - lead);
  });
};

/**
 * Lists what has gone through a skill, newest first, each with the agents that did it and how long
 * they took, in a box high enough for it.
 */
const drawPassed = (
  grid: Grid,
  ctx: FrameContext,
  box: Rect,
  visits: readonly SkillVisit[],
): void => {
  const w = box.w - 4;

  const line = (
    { ended, started }: { ended: null | number; started: number },
    indent: string,
    name: Segment,
    about: string,
  ) => ({
    about,
    indent,
    name,
    over: ended !== null,
    took: span((ended ?? ctx.runClock) - started),
  });

  const lines = [...visits]
    .sort((a, b) => b.arrived - a.arrived)
    .flatMap(visit => [
      line(
        { ended: visit.endedLog, started: visit.arrivedLog },
        '',
        { bold: true, fg: developerColor(ctx.state, visit.developer), text: visit.label },
        titleOf(ctx, visit.label),
      ),
      ...visit.launched.map(agent =>
        line(
          { ended: agent.endedLog, started: agent.startedLog },
          '  ',
          { fg: Palette.text, text: shownName(agent) },
          agent.summary ?? '',
        ),
      ),
    ]);
  const room = box.h - 5;
  lines
    .slice(0, lines.length > room ? room - 1 : room)
    .forEach(({ about, indent, name, over, took }, index) => {
      const y = box.y + 4 + index;
      const lead = width(indent) + 2;
      const label = fit(name.text, w - lead - width(took) - 1).trimEnd();
      const left = w - lead - width(label) - width(took) - 2;
      grid.segments(
        box.x + 2,
        y,
        [
          { fg: over ? Palette.green : Palette.amber, text: `${indent}${over ? '✓' : '▶'} ` },
          { ...name, text: label },
          { fg: Palette.muted, text: left > 6 ? ` ${fit(about, left)}` : '' },
        ],
        w,
      );
      grid.put(box.x + 2 + w - width(took), y, took, { fg: Palette.muted });
    });
  if (lines.length > room) {
    grid.put(box.x + 2, box.y + box.h - 2, `… ${lines.length - room + 1} more`, {
      fg: Palette.faint,
    });
  }
};

/**
 * Finds the title of the issue or pull request a label names, or nothing for a developer's own.
 */
const titleOf = (ctx: FrameContext, label: string): string => {
  const number = Number(/^#(\d+)/.exec(label)?.[1] ?? Number.NaN);
  return plainTitle(
    lookup(ctx.state.pullRequests, number)?.title ??
      lookup(ctx.state.story.issueTitles, number) ??
      '',
  );
};

/**
 * Draws the workflow as a map of skills: each piece of work a dot in its developer's color, with
 * a small dot for every agent launched on it, gliding along the edges as it moves on to its next
 * skill.
 */
export const drawSkillFlow = (grid: Grid, ctx: FrameContext, rect: Rect): void => {
  const visits = skillVisits(ctx.state, ctx.display);

  const wantedBy = (nodes: readonly { id: SkillId }[]): number =>
    5 +
    Math.max(
      1,
      ...nodes.map(({ id }) =>
        visits
          .filter(visit => visit.skill === id)
          .reduce((rows, visit) => rows + 1 + visit.launched.length, 0),
      ),
    );

  const geo = geometry(rect, [
    wantedBy(SkillNodes.slice(0, PerRow)),
    wantedBy(SkillNodes.slice(PerRow)),
  ]);
  const live = visits.filter(
    visit =>
      visit.ended === null ||
      (visit.latest &&
        ctx.display - Math.max(visit.ended, arrivedAt(ctx, visit)) <
          (isSettled(ctx.state) ? 0 : LingerSeconds)),
  );
  const busy = new Set(live.filter(visit => visit.ended === null).map(visit => visit.skill));
  drawEdges(grid, geo, busy);
  /* Work on its way rides the edges, the furthest along first. A dot with no room there yet waits
     in the box it leaves, so no dot or number ever covers another. */
  const taken = new Set<string>();
  const moving = live
    .flatMap(visit => {
      if (!visit.latest || visit.from === null || ctx.display >= arrivedAt(ctx, visit)) {
        return [];
      }
      const legs = legsBetween(geo, indexOf(visit.from), indexOf(visit.skill));
      const total = legs.reduce((sum, leg) => sum + leg.length, 0);
      const cells = total * easeInOut((ctx.display - visit.arrived) / TravelSeconds);
      return [{ cells, legs, visit }];
    })
    .sort((a, b) => b.cells - a.cells)
    .map(({ cells, legs, visit }) => {
      const size = (visit.label === '' ? 0 : visit.label.length + 1) + 2;

      const cellsOf = (at: Point): string[] =>
        Array.from({ length: size }, (_cell, index) => `${at.x + index},${at.y}`);

      const at = Array.from({ length: Math.ceil(cells) + 1 }, (_cell, back) =>
        pointAt(legs, cells - back),
      ).find(
        point =>
          point.x + size <= rect.x + rect.w && cellsOf(point).every(cell => !taken.has(cell)),
      );
      if (at !== undefined) {
        cellsOf(at).forEach(cell => taken.add(cell));
      }
      return { at, visit };
    });
  SkillNodes.forEach((node, index) => {
    const box = geo.boxes.at(index);
    if (box === undefined) {
      return;
    }
    const lit = busy.has(node.id);
    grid.box(box.x, box.y, box.w, box.h, { fg: lit ? Palette.accent : Palette.rail });
    const through = visits.filter(visit => visit.skill === node.id).length;
    const count = through === 0 ? '' : ` ${through} ${isSettled(ctx.state) ? 'in all' : 'so far'} `;
    const mark = KindMarks[StageKind[node.id]];
    grid.segments(
      box.x + 1,
      box.y,
      [
        { fg: lit ? mark.style.fg : Palette.muted, text: ` ${mark.icon} ` },
        { bold: lit, fg: lit ? Palette.title : Palette.muted, text: `${node.id} ` },
      ],
      box.w - 2,
    );
    if (node.id.length + count.length + 7 <= box.w) {
      grid.put(box.x + box.w - 1 - count.length, box.y, count, { fg: Palette.faint });
    }
    const here = live.filter(
      visit => visit.skill === node.id && ctx.display >= arrivedAt(ctx, visit),
    );
    const leaving = moving.flatMap(({ at, visit }) =>
      at === undefined && visit.from === node.id ? [visit] : [],
    );
    if (box.h > BoxRows) {
      drawPassed(
        grid,
        ctx,
        box,
        visits.filter(visit => visit.skill === node.id),
      );
    }
    const ordered = [...leaving, ...here].sort(
      (a, b) => Number(a.ended !== null) - Number(b.ended !== null),
    );
    const w = box.w - 4;
    if (ordered.length === 0) {
      grid.put(box.x + 2, box.y + 1, fit(node.cast, w), { fg: Palette.faint });
      grid.put(box.x + 2, box.y + 2, fit(node.does, w), { fg: Palette.faint });
      return;
    }
    const rows = ordered.length > 2 ? 1 : 2;
    ordered.slice(0, rows).forEach((visit, row) => {
      drawVisit(grid, ctx, { w, x: box.x + 2, y: box.y + 1 + row }, visit, ordered.length === 1);
    });
    if (ordered.length > rows) {
      grid.segments(
        box.x + 2,
        box.y + 2,
        ordered.slice(rows).flatMap(visit => visitMarks(ctx, visit)),
        w,
      );
    }
  });
  for (const { at, visit } of moving) {
    if (at !== undefined) {
      grid.segments(at.x, at.y, [
        { bold: true, fg: developerColor(ctx.state, visit.developer), text: '■' },
        { fg: Palette.text, text: visit.label === '' ? ' ' : ` ${visit.label} ` },
      ]);
    }
  }
};
