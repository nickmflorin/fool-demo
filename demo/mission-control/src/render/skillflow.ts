import type { SkillId, SkillVisit } from '../flow.ts';
import type { FrameContext } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment, Style } from './grid.ts';

import { SkillNodes, skillVisits } from '../flow.ts';
import { plural } from '../words.ts';

import { fit, width } from './grid.ts';
import { developerColor, easeInOut, Palette } from './theme.ts';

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
 * Defines the rows of a skill's box: its name set into the frame, over one row for the work there
 * now, or who works there while nothing is.
 */
const BoxRows = 3;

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
 * Lays the skills out as two rows of boxes, the second running back under the first.
 */
const geometry = (rect: Rect): Geometry => {
  const gap = 4;
  const boxW = Math.max(8, Math.floor((rect.w - (PerRow - 1) * gap) / PerRow));
  const between = Math.max(1, Math.min(5, rect.h - 2 * BoxRows));
  // Opened full screen, the map keeps its shape in the middle of the panel.
  const y = rect.y + Math.max(0, Math.floor((rect.h - 2 * BoxRows - between) / 2));
  const boxes = SkillNodes.map((_node, index): Rect => {
    const top = index < PerRow;
    const column = top ? index : SkillNodes.length - 1 - index;
    return {
      h: BoxRows,
      w: boxW,
      x: rect.x + column * (boxW + gap),
      y: top ? y : y + BoxRows + between,
    };
  });
  return {
    boxes,
    rail: boxes.map(box => ({
      x: box.x + Math.floor(box.w / 2),
      y: y + BoxRows + Math.floor(between / 2),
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

const arrivedAt = (visit: SkillVisit): number =>
  visit.from === null ? visit.arrived : visit.arrived + TravelSeconds;

/**
 * Builds the marks one piece of work shows in a box: a dot in its developer's color and its number.
 */
const visitMarks = (ctx: FrameContext, visit: SkillVisit): Segment[] => {
  const over = visit.ended !== null;
  return [
    {
      bold: true,
      fg: over ? Palette.faint : developerColor(ctx.state, visit.developer),
      text: '●',
    },
    { fg: over ? Palette.faint : Palette.text, text: visit.label === '' ? '' : ` ${visit.label}` },
    { text: '  ' },
  ];
};

/**
 * Builds the line of a skill's live agents: a ring each in their developer's color, then the count.
 */
const agentMarks = (ctx: FrameContext, visits: readonly SkillVisit[], room: number): Segment[] => {
  const rings = visits.flatMap(visit =>
    visit.agents.map(
      (): Segment => ({
        fg: developerColor(ctx.state, visit.developer),
        text: '◎',
      }),
    ),
  );
  const count = ` ${plural(rings.length, 'agent')}`;
  return [...rings.slice(0, room - count.length), { fg: Palette.text, text: count }];
};

const segmentsWidth = (parts: readonly Segment[]): number =>
  parts.reduce((sum, part) => sum + width(part.text), 0);

/**
 * Draws the workflow as a map of skills: each piece of work a dot in its developer's color, with
 * a small dot for every agent launched on it, gliding along the edges as it moves on to its next
 * skill.
 */
export const drawSkillFlow = (grid: Grid, ctx: FrameContext, rect: Rect): void => {
  const geo = geometry(rect);
  const visits = skillVisits(ctx.state, ctx.display);
  const live = visits.filter(
    visit =>
      visit.ended === null ||
      (visit.latest &&
        ctx.display - Math.max(visit.ended, arrivedAt(visit)) <
          (ctx.state.finished ? 0 : LingerSeconds)),
  );
  const busy = new Set(live.filter(visit => visit.ended === null).map(visit => visit.skill));
  drawEdges(grid, geo, busy);
  /* Work on its way rides the edges, the furthest along first. A dot with no room there yet waits
     in the box it leaves, so no dot or number ever covers another. */
  const taken = new Set<string>();
  const moving = live
    .flatMap(visit => {
      if (!visit.latest || visit.from === null || ctx.display >= arrivedAt(visit)) {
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
    const count = through === 0 ? '' : ` ${through} ${ctx.state.finished ? 'in all' : 'so far'} `;
    grid.segments(
      box.x + 1,
      box.y,
      [{ bold: lit, fg: lit ? Palette.title : Palette.muted, text: ` ${node.id} ` }],
      box.w - 2,
    );
    if (node.id.length + count.length + 5 <= box.w) {
      grid.put(box.x + box.w - 1 - count.length, box.y, count, { fg: Palette.faint });
    }
    const here = live.filter(visit => visit.skill === node.id && ctx.display >= arrivedAt(visit));
    const leaving = moving.flatMap(({ at, visit }) =>
      at === undefined && visit.from === node.id ? [visit] : [],
    );
    const ordered = [...leaving, ...here].sort(
      (a, b) => Number(a.ended !== null) - Number(b.ended !== null),
    );
    if (ordered.length === 0) {
      grid.put(box.x + 2, box.y + 1, fit(node.agents, box.w - 4), { fg: Palette.faint });
      return;
    }
    // The agents at work sit at the right, as many rings as leave the work itself its room.
    const agents = here.some(visit => visit.agents.length > 0)
      ? agentMarks(ctx, here, Math.floor((box.w - 4) / 2))
      : [];
    const agentsX = box.x + box.w - 2 - segmentsWidth(agents);
    grid.segments(agentsX, box.y + 1, agents);
    let x = box.x + 2;
    for (const [at, visit] of ordered.entries()) {
      const marks = visitMarks(ctx, visit);
      if (x + segmentsWidth(marks) > agentsX - (at < ordered.length - 1 ? 3 : 0)) {
        grid.put(x, box.y + 1, `+${ordered.length - at}`, { fg: Palette.muted });
        break;
      }
      x = grid.segments(x, box.y + 1, marks);
    }
  });
  for (const { at, visit } of moving) {
    if (at !== undefined) {
      grid.segments(at.x, at.y, [
        { bold: true, fg: developerColor(ctx.state, visit.developer), text: '●' },
        { fg: Palette.text, text: visit.label === '' ? ' ' : ` ${visit.label} ` },
      ]);
    }
  }
};
