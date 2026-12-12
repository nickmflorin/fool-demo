import type { AgentRow, Place } from '../state.ts';
import type { FrameContext } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid, Style } from './grid.ts';

import { fit, width } from './grid.ts';
import { developerColor, easeInOut, KindGlyph, mix, Palette, pulse } from './theme.ts';

/**
 * The skills a piece of work passes through, in order, with the agents each one runs.
 */
export const SkillNodes = [
  { agents: 'picks the next issues', brief: 'next issues', id: 'backlog-working' },
  { agents: 'issue-implementer', brief: 'implementer', id: 'issues-implementing' },
  { agents: 'pr-reviewer, self mode', brief: 'self review', id: 'pr-self-reviewing' },
  { agents: 'pr-reviewer · pr-finding-refuter', brief: 'reviewer', id: 'pr-reviewing' },
  { agents: 'pr-writer · code-fixer', brief: 'pr-writer', id: 'pr-addressing' },
  { agents: 'watches the run', brief: 'watches CI', id: 'pr-watching-ci' },
  { agents: 'test-writer · pr-writer', brief: 'test-writer', id: 'pr-fixing-ci' },
  { agents: 'conflict-resolver', brief: 'resolver', id: 'pr-rebasing' },
  { agents: 'drives it to merged', brief: 'to merged', id: 'pr-landing' },
  { agents: 'the merge gate', brief: 'merge gate', id: 'pr-merging' },
] as const;

export type SkillId = (typeof SkillNodes)[number]['id'];

const StationNode: Record<string, SkillId> = {
  ci: 'pr-watching-ci',
  draft: 'pr-self-reviewing',
  fix: 'pr-addressing',
  implement: 'issues-implementing',
  issues: 'backlog-working',
  merged: 'pr-merging',
  rebase: 'pr-rebasing',
  review: 'pr-reviewing',
};

/**
 * Seconds a dot takes to travel from one skill to the next.
 */
export const TravelSeconds = 1.1;
/**
 * Seconds a finished agent's dot stays, fading, at the skill it ended in.
 */
const LingerSeconds = 2.5;

const nodeOfPlace = (agent: Pick<AgentRow, 'description' | 'type'>, place: Place): SkillId => {
  if (
    place.station === 'fix' &&
    (agent.type === 'test-writer' || /\bCI\b|failing|red check/i.test(agent.description))
  ) {
    return 'pr-fixing-ci';
  }
  return StationNode[place.station] ?? 'backlog-working';
};

/**
 * The skill an agent is working in now.
 */
export const nodeOf = (agent: AgentRow): SkillId => nodeOfPlace(agent, agent);

const indexOf = (id: SkillId): number => SkillNodes.findIndex(node => node.id === id);

interface Geometry {
  boxes: Rect[];
  boxH: number;
  boxW: number;
  gap: number;
  /**
   * The row the edges and the travelling dots run along, per node.
   */
  lane: { x: number; y: number }[];
  /**
   * Rows in each box for the list of agents working there.
   */
  listRows: number;
  types: boolean;
  wrap: boolean;
}

const MaxName = Math.max(...SkillNodes.map(node => node.id.length));

const geometry = (rect: Rect): Geometry => {
  const gap = 3;
  const boxW = Math.max(8, Math.floor((rect.w - 4 * gap) / 5));
  const wrap = boxW - 3 < MaxName;
  const baseH = wrap ? 5 : 4;
  // A tall panel grows the boxes, and each one lists the agents working in it.
  const boxH = baseH + Math.max(0, Math.min(6, Math.floor((rect.h - 2 * (baseH + 1) - 6) / 2)));
  const types = rect.h >= 2 * (boxH + 1) + 1;
  const tierH = boxH + (types ? 1 : 0);
  const used = 5 * boxW + 4 * gap;
  const x0 = rect.x + Math.max(0, Math.floor((rect.w - used) / 2));
  const spare = Math.max(1, rect.h - 2 * tierH);
  const topY = rect.y + Math.max(0, Math.floor((spare - 1) / 3));
  const bottomY = Math.min(rect.y + rect.h - tierH, topY + tierH + Math.max(1, Math.min(3, spare)));
  const boxes = SkillNodes.map((_node, index) => {
    const column = index < 5 ? index : 9 - index;
    return { h: boxH, w: boxW, x: x0 + column * (boxW + gap), y: index < 5 ? topY : bottomY };
  });
  const lane = boxes.map(box => ({ x: box.x + Math.floor(box.w / 2), y: box.y + box.h - 2 }));
  return { boxes, boxH, boxW, gap, lane, listRows: boxH - baseH, types, wrap };
};

const nameLines = (id: string, room: number, wrap: boolean): string[] => {
  if (!wrap || id.length <= room) {
    return [id];
  }
  // Break at the last hyphen that still lets the first line fit, so no word is cut.
  let cut = -1;
  for (let index = id.indexOf('-'); index >= 0; index = id.indexOf('-', index + 1)) {
    if (index + 1 <= room) {
      cut = index + 1;
    }
  }
  if (cut < 0) {
    cut = id.indexOf('-') + 1;
  }
  return [id.slice(0, cut), id.slice(cut)].map(part => fit(part, room));
};

/**
 * Where on the path from one skill to another a dot is, `fraction` of the way along.
 */
/**
 * A node's caption: its agents in whole names where they fit, else its short form.
 */
const caption = (node: (typeof SkillNodes)[number], room: number): string => {
  if (width(node.agents) <= room) {
    return node.agents;
  }
  const names = node.agents.includes(' · ') ? wholeNames(node.agents, room) : '';
  return names !== '' && !names.endsWith('…') ? names : fit(node.brief, room);
};

/**
 * As many whole names of a ` · ` list as fit, then how many were left out.
 */
const wholeNames = (list: string, room: number): string => {
  const names = list.split(' · ');
  let text = '';
  for (let index = 0; index < names.length; index += 1) {
    const next = text === '' ? names[index]! : `${text} · ${names[index]}`;
    const more = names.length - index - 1;
    if (width(next) + (more > 0 ? 3 : 0) > room) {
      return text === '' ? fit(names[index]!, room) : `${text} +${names.length - index}`;
    }
    text = next;
  }
  return text;
};

const pathLength = (geo: Geometry, from: number, to: number): number => {
  let total = 0;
  const step = from <= to ? 1 : -1;
  for (let index = from; index !== to; index += step) {
    const a = geo.lane[index]!;
    const b = geo.lane[index + step]!;
    total += Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
  }
  return total;
};

const along = (
  geo: Geometry,
  from: number,
  to: number,
  fraction: number,
): { dx: number; dy: number; x: number; y: number } => {
  const step = from <= to ? 1 : -1;
  const points: { x: number; y: number }[] = [];
  for (let index = from; index !== to + step; index += step) {
    points.push(geo.lane[index]!);
  }
  const lengths = points
    .slice(1)
    .map(
      (point, index) => Math.abs(point.x - points[index]!.x) + Math.abs(point.y - points[index]!.y),
    );
  const total = lengths.reduce((sum, value) => sum + value, 0);
  let left = total * fraction;
  for (let index = 0; index < lengths.length; index += 1) {
    const a = points[index]!;
    const b = points[index + 1]!;
    if (left <= lengths[index]! || index === lengths.length - 1) {
      const k = lengths[index] === 0 ? 1 : Math.min(1, left / lengths[index]!);
      return {
        dx: Math.sign(b.x - a.x),
        dy: Math.sign(b.y - a.y),
        x: Math.round(a.x + (b.x - a.x) * k),
        y: Math.round(a.y + (b.y - a.y) * k),
      };
    }
    left -= lengths[index]!;
  }
  return { ...points[points.length - 1]!, dx: 0, dy: 0 };
};

const drawEdges = (grid: Grid, geo: Geometry, hot: Set<number>): void => {
  for (let index = 0; index < SkillNodes.length - 1; index += 1) {
    const a = geo.boxes[index]!;
    const b = geo.boxes[index + 1]!;
    const lit = hot.has(index) || hot.has(index + 1);
    const style: Style = { fg: lit ? Palette.accent : Palette.track };
    const y = geo.lane[index]!.y;
    if (index === 4) {
      const x = geo.lane[index]!.x;
      for (let row = a.y + a.h; row < b.y; row += 1) {
        grid.put(x, row, row === b.y - 1 ? '▼' : '│', style);
      }
    } else if (index < 4) {
      const from = a.x + a.w;
      for (let column = from; column < b.x; column += 1) {
        grid.put(column, y, column === b.x - 1 ? '▶' : '─', style);
      }
    } else {
      for (let column = b.x + b.w; column < a.x; column += 1) {
        grid.put(column, y, column === b.x + b.w ? '◀' : '─', style);
      }
    }
  }
};

const restingDots = (agents: AgentRow[], display: number): AgentRow[] =>
  agents.filter(
    agent =>
      (agent.finished === null || display - agent.finished.display < LingerSeconds) &&
      display - agent.movedDisplay >= TravelSeconds,
  );

/**
 * Renders the workflow as a graph of skills, each agent a dot in its developer's color that travels the edges as its work moves.
 */
/**
 * The empty band between the two rows of skill boxes, left of the down connector: where toasts go.
 */
export const flowBand = (panel: Rect): Rect => {
  const geo = geometry({ h: panel.h - 2, w: panel.w - 2, x: panel.x + 1, y: panel.y + 1 });
  const top = geo.boxes[0]!;
  const bottom = geo.boxes[5]!;
  const y = top.y + top.h + (geo.types ? 1 : 0);
  const connector = geo.lane[4]!.x;
  return {
    h: Math.max(0, bottom.y - y),
    w: Math.max(0, connector - 2 - panel.x - 1),
    x: panel.x + 1,
    y,
  };
};

export const drawSkillFlow = (
  grid: Grid,
  ctx: FrameContext,
  rect: Rect,
  selected: null | string,
): void => {
  const { display } = ctx;
  const geo = geometry(rect);
  const agents = ctx.state.agents.filter(agent => agent.launchedDisplay <= display);
  const present = agents.filter(agent => agent.finished === null);
  const hot = new Set(present.map(agent => indexOf(nodeOf(agent))));
  drawEdges(grid, geo, hot);

  const resting = restingDots(agents, display);
  SkillNodes.forEach((node, index) => {
    const box = geo.boxes[index]!;
    const here = resting.filter(agent => nodeOf(agent) === node.id);
    const busy = here.some(agent => agent.finished === null);
    const glow = busy ? 0.55 + 0.45 * pulse(display + index * 0.3, 0.8) : 0;
    const border: Style = { fg: busy ? mix(Palette.rail, Palette.accent, glow) : Palette.rail };
    grid.put(box.x, box.y, `╭${'─'.repeat(box.w - 2)}╮`, border);
    for (let row = box.y + 1; row < box.y + box.h - 1; row += 1) {
      grid.put(box.x, row, '│', border);
      grid.paint(
        box.x + 1,
        row,
        box.w - 2,
        busy ? { bg: mix(Palette.background, Palette.accent, 0.08) } : {},
      );
      grid.put(box.x + box.w - 1, row, '│', border);
    }
    grid.put(box.x, box.y + box.h - 1, `╰${'─'.repeat(box.w - 2)}╯`, border);
    const live = here.filter(agent => agent.finished === null).length;
    if (live > 0) {
      grid.put(box.x + box.w - 3 - String(live).length, box.y, ` ${live} `, {
        bg: Palette.accent,
        bold: true,
        fg: Palette.ink,
      });
    }
    nameLines(node.id, box.w - 3, geo.wrap).forEach((line, row) => {
      grid.put(box.x + 2, box.y + 1 + row, line, {
        bold: busy,
        fg: busy ? Palette.title : Palette.muted,
      });
    });
    const first = here.find(agent => agent.finished === null);
    if (first !== undefined) {
      grid.hit(
        box.x,
        box.y,
        box.w,
        box.h,
        { id: first.id, kind: 'agent' },
        `inspect ${first.type} in ${node.id}`,
      );
    }
    // The agents at rest here: one dot each, shaped by what the agent is and colored by whose it is.
    let x = box.x + 2;
    const room = box.x + box.w - 2;
    const shown = here.slice(0, Math.max(0, Math.floor((room - x) / 2)));
    for (const agent of shown) {
      const mine = agent.id === selected;
      const fade =
        agent.finished === null
          ? 0
          : Math.min(1, (display - agent.finished.display) / LingerSeconds);
      const color = mix(developerColor(ctx.state, agent.developer), Palette.background, fade * 0.8);
      grid.hit(
        x,
        box.y + box.h - 2,
        1,
        1,
        { id: agent.id, kind: 'agent' },
        `inspect ${agent.type} ${agent.pullRequest === null ? `on issue ${agent.issue ?? ''}` : `on #${agent.pullRequest}`}`,
      );
      grid.put(
        x,
        box.y + box.h - 2,
        KindGlyph[agent.kind],
        mine ? { bg: Palette.title, bold: true, fg: Palette.ink } : { bold: true, fg: color },
      );
      x += 2;
    }
    if (here.length > shown.length) {
      grid.put(room - 2, box.y + box.h - 2, `+${here.length - shown.length}`, {
        fg: Palette.muted,
      });
    }
    const listTop = box.y + 1 + (geo.wrap ? 2 : 1);
    here
      .filter(agent => agent.finished === null)
      .slice(0, geo.listRows)
      .forEach((agent, row) => {
        const step = agent.progress === null ? '' : ` ${agent.progress.state}`;
        grid.hit(
          box.x + 1,
          listTop + row,
          box.w - 2,
          1,
          { id: agent.id, kind: 'agent' },
          `inspect ${agent.type}`,
        );
        grid.segments(
          box.x + 2,
          listTop + row,
          [
            {
              bold: true,
              fg: developerColor(ctx.state, agent.developer),
              text: `${KindGlyph[agent.kind]} `,
            },
            {
              bold: agent.id === selected,
              fg: agent.id === selected ? Palette.title : Palette.text,
              text: `${agent.pullRequest === null ? `issue ${agent.issue ?? ''}` : `#${agent.pullRequest}`} `,
            },
            { fg: Palette.muted, text: agent.type },
            { fg: Palette.faint, text: step },
          ],
          box.w - 3,
        );
      });
    if (geo.types) {
      grid.put(box.x + 1, box.y + box.h, caption(node, box.w + geo.gap - 2), {
        fg: busy ? Palette.muted : Palette.faint,
      });
    }
  });

  // The agents in transit, drawn last so they ride over the edges, each with a short trail behind it.
  for (const agent of agents) {
    const age = display - agent.movedDisplay;
    if (agent.from === null || age < 0 || age >= TravelSeconds) {
      continue;
    }
    const from = indexOf(nodeOfPlace(agent, agent.from));
    const to = indexOf(nodeOf(agent));
    if (from === to) {
      continue;
    }
    const progress = easeInOut(age / TravelSeconds);
    const at = along(geo, from, to, progress);
    const boxAt = (x: number, y: number): Rect | undefined =>
      geo.boxes.find(box => x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h);
    const color = developerColor(ctx.state, agent.developer);
    // The trail follows the path behind the dot, and never covers a skill's name.
    const length = Math.max(1, pathLength(geo, from, to));
    for (let back = 1; back <= 3; back += 1) {
      const fraction = progress - back / length;
      if (fraction < 0) {
        break;
      }
      const point = along(geo, from, to, fraction);
      if (boxAt(point.x, point.y) !== undefined) {
        continue;
      }
      grid.put(point.x, point.y, point.dy === 0 ? '━' : '┃', {
        fg: mix(color, Palette.background, 0.25 + back * 0.2),
      });
    }
    const mine = agent.id === selected;
    const inside = boxAt(at.x, at.y);
    if (inside !== undefined && at.y !== inside.y + inside.h - 2) {
      continue;
    }
    grid.put(
      at.x,
      at.y,
      KindGlyph[agent.kind],
      mine ? { bg: Palette.title, bold: true, fg: Palette.ink } : { bold: true, fg: color },
    );
  }

  const legendY = rect.y + rect.h - 1;
  const lowest = Math.max(...geo.boxes.map(box => box.y + box.h + (geo.types ? 1 : 0)));
  if (legendY >= lowest) {
    const legend = `${KindGlyph.implementer} implementer  ${KindGlyph.reviewer} reviewer  ${KindGlyph.writer} writer  ${KindGlyph.resolver} resolver   color: whose fleet`;
    grid.put(
      rect.x + Math.max(0, Math.floor((rect.w - width(legend)) / 2)),
      legendY,
      fit(legend, rect.w),
      { fg: Palette.faint },
    );
  }
};
