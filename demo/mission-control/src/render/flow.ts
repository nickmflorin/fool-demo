import type { AgentKind, AgentRow, BoardState, Place, WorkToken } from '../state.ts';
import type { FrameContext } from './context.ts';
import type { Grid, Segment } from './grid.ts';
import type { Station } from '../events.ts';

import { Stations } from '../events.ts';

import { seeded } from './effects.ts';
import { width } from './grid.ts';
import { developerColor, easeInOut, KindGlyph, KindVerb, mix, Palette, pulse } from './theme.ts';

export const FlowRows = 9;

const StationLabel: Record<Station, string> = {
  ci: 'CI',
  draft: 'DRAFT PR',
  fix: 'FIX',
  implement: 'IMPLEMENT',
  issues: 'ISSUES',
  merged: 'MERGED',
  rebase: 'REBASE',
  review: 'REVIEW',
};

const HeldGlyph: Record<AgentKind, string> = {
  implementer: '○',
  resolver: '△',
  reviewer: '◇',
  writer: '□',
};

/**
 * Where the cluster above a station seats each agent: the column offset from the station, and the row (1 is nearest the track).
 */
const ClusterSlots: readonly (readonly [number, number])[] = [
  [0, 1],
  [-1, 0],
  [1, 0],
  [-2, 1],
  [2, 1],
  [-3, 0],
  [3, 0],
  [-4, 1],
  [4, 1],
  [-5, 0],
  [5, 0],
  [-6, 1],
  [6, 1],
];

const AgentMoveSeconds = 1.1;
const TokenMoveSeconds = 1.0;
const TrailCells = 7;
const FadeOutSeconds = 1.3;
const TokenRows = 4;

interface Geometry {
  cell: number;
  center: (station: Station) => number;
  /**
   * Under sixteen columns a station, a chip loses its end caps so four still fit in a row.
   */
  compact: boolean;
  laneY: number;
  perRow: number;
  pitch: number;
  tokenY: number;
  trackY: number;
  y: number;
}

const geometry = (ctx: FrameContext, y: number): Geometry => {
  const cell = Math.floor((ctx.cols - 2) / Stations.length);
  const offset = Math.floor((ctx.cols - cell * Stations.length) / 2);
  return {
    cell,
    center: station => offset + Stations.indexOf(station) * cell + Math.floor(cell / 2),
    compact: cell < 16,
    laneY: y + 4,
    perRow: cell < 16 ? 4 : 3,
    pitch: cell < 16 ? 3 : 5,
    tokenY: y + 5,
    trackY: y + 3,
    y,
  };
};

const agentSeat = (geo: Geometry, place: Place): { x: number; y: number } => {
  const [dx, row] = ClusterSlots[place.slot % ClusterSlots.length]!;
  return { x: geo.center(place.station) + dx, y: geo.y + 1 + row };
};

const tokenSeat = (geo: Geometry, place: Place): { x: number; y: number } => {
  const slot = place.slot % (geo.perRow * TokenRows);
  const row = Math.floor(slot / geo.perRow);
  return {
    x:
      geo.center(place.station) -
      Math.floor((geo.perRow * geo.pitch) / 2) +
      (slot % geo.perRow) * geo.pitch,
    y: geo.tokenY + (place.station === 'merged' ? TokenRows - 1 - row : row),
  };
};

/**
 * A point on the path seat, then the rail row, then the other seat, at `p` of its length.
 */
const along = (
  from: { x: number; y: number },
  to: { x: number; y: number },
  railY: number,
  p: number,
): { direction: number; onRail: boolean; x: number; y: number } => {
  const down = Math.abs(railY - from.y);
  const across = Math.abs(to.x - from.x);
  const up = Math.abs(railY - to.y);
  const total = down + across + up;
  const direction = Math.sign(to.x - from.x) || 1;
  const at = p * total;
  if (at < down) {
    return {
      direction,
      onRail: false,
      x: from.x,
      y: Math.round(from.y + Math.sign(railY - from.y) * at),
    };
  }
  if (at <= down + across) {
    return { direction, onRail: true, x: Math.round(from.x + direction * (at - down)), y: railY };
  }
  return {
    direction,
    onRail: false,
    x: to.x,
    y: Math.round(railY + Math.sign(to.y - railY) * (at - down - across)),
  };
};

const drawTrack = (grid: Grid, ctx: FrameContext, geo: Geometry): void => {
  const { state } = ctx;
  const first = geo.center('issues') - 5;
  const last = geo.center('merged') + 5;
  grid.put(first, geo.trackY, '━'.repeat(last - first + 1), { fg: Palette.track });
  Stations.forEach((station, index) => {
    const x = geo.center(station);
    const tokens = Object.values(state.work).filter(token => token.station === station).length;
    const agents = state.agents.filter(
      agent => agent.station === station && agent.finished === null,
    ).length;
    const count = station === 'merged' ? state.mergedCount : tokens;
    const live = tokens + agents > 0;
    const justMerged =
      station === 'merged' &&
      state.lastMergeDisplay !== null &&
      ctx.display - state.lastMergeDisplay < 1.2
        ? 1 - (ctx.display - state.lastMergeDisplay) / 1.2
        : 0;
    const nodeColor = station === 'merged' ? Palette.green : live ? Palette.white : Palette.rail;
    grid.put(x, geo.trackY, '◉', { bold: live, fg: mix(nodeColor, Palette.white, justMerged) });
    if (index < Stations.length - 1) {
      grid.put(x + Math.floor(geo.cell / 2), geo.trackY, '▸', { fg: Palette.rail });
    }
    const label = StationLabel[station];
    const text = `${label} ${count}`;
    const lx = x - Math.floor(width(text) / 2);
    const labelColor = station === 'merged' ? Palette.green : live ? Palette.text : Palette.muted;
    grid.put(lx, geo.y, label, { bold: true, fg: mix(labelColor, Palette.white, justMerged) });
    grid.put(lx + width(label) + 1, geo.y, String(count), {
      bold: true,
      fg: count === 0 ? Palette.faint : station === 'merged' ? Palette.green : Palette.white,
    });
  });
};

const conflictFiles = (state: BoardState): Set<string> =>
  new Set(
    Object.values(state.pullRequests)
      .filter(row => !row.merged && row.conflict !== '')
      .map(row => row.conflict),
  );

const drawChip = (
  grid: Grid,
  ctx: FrameContext,
  geo: Geometry,
  x: number,
  y: number,
  token: WorkToken,
  sparks: Set<string>,
): void => {
  const { display, state } = ctx;
  const put = (parts: Segment[]): void => {
    grid.segments(x, y, geo.compact ? parts.slice(1, 2) : parts);
  };
  const number = String(token.number % 100).padStart(2, ' ');
  const appear =
    token.from === null ? Math.min(1, Math.max(0, (display - token.movedDisplay) / 0.4)) : 1;
  if (token.kind === 'issue') {
    const issue = state.issues[token.number];
    const parked = issue?.labels.includes('needs-design') === true;
    const color = parked ? Palette.faint : developerColor(state, issue?.author ?? '');
    put([
      { fg: mix(Palette.background, Palette.rail, appear), text: '[' },
      { bold: !parked, fg: mix(Palette.background, color, appear), text: number },
      { fg: mix(Palette.background, Palette.rail, appear), text: ']' },
    ]);
    return;
  }
  const row = state.pullRequests[token.number];
  if (row === undefined) {
    return;
  }
  const own = developerColor(state, row.author);
  if (row.leftOpen) {
    put([
      { fg: Palette.amber, text: '[' },
      { bold: true, fg: geo.compact ? Palette.amber : own, text: number },
      { fg: Palette.amber, text: ']' },
    ]);
    return;
  }
  const red = row.ciRed && !row.merged;
  const clash = !row.merged && row.conflict !== '' && sparks.has(row.conflict);
  const flash = clash ? pulse(display, 5) : 0;
  const solid = red
    ? mix(Palette.fail, '#ff8a8a', pulse(display, 4) * 0.5)
    : mix(own, Palette.amber, flash * 0.8);
  const ghost = row.isDraft && !red;
  const fill = mix(Palette.background, ghost ? mix(Palette.background, solid, 0.3) : solid, appear);
  put([
    { fg: fill, text: '▐' },
    { bg: fill, bold: true, fg: ghost ? own : red ? Palette.white : Palette.ink, text: number },
    { fg: fill, text: '▌' },
  ]);
  const sharesFile = row.conflict !== '' && sparks.has(row.conflict);
  if (sharesFile) {
    grid.put(x - 1, y, '↯', {
      bold: true,
      fg: pulse(display, 5) > 0.5 ? Palette.amber : Palette.white,
    });
  }
};

const drawBurst = (
  grid: Grid,
  geo: Geometry,
  x: number,
  y: number,
  seed: number,
  age: number,
): void => {
  if (age < 0 || age > 0.9) {
    return;
  }
  const random = seeded(seed);
  for (let index = 0; index < 14; index += 1) {
    const angle = random() * Math.PI * 2;
    const speed = 6 + random() * 12;
    const glyph = ['✦', '·', '*', '✧'][Math.floor(random() * 4)]!;
    const px = Math.round(x + 1.5 + Math.cos(angle) * speed * age * 1.8);
    const py = Math.round(y + Math.sin(angle) * speed * age * 0.45);
    if (py < geo.y || py >= geo.y + FlowRows || px < 0 || px >= grid.cols) {
      continue;
    }
    if (grid.charAt(px, py) !== ' ') {
      continue;
    }
    grid.put(px, py, glyph, {
      bold: true,
      fg: mix(Palette.green, Palette.white, random() * (1 - age)),
    });
  }
};

const drawTokens = (grid: Grid, ctx: FrameContext, geo: Geometry): void => {
  const sparks = conflictFiles(ctx.state);
  const tokens = Object.values(ctx.state.work).sort((a, b) => a.movedDisplay - b.movedDisplay);
  for (const token of tokens) {
    const seat = tokenSeat(geo, token);
    const age = ctx.display - token.movedDisplay;
    if (token.from !== null && age < TokenMoveSeconds) {
      const point = along(
        tokenSeat(geo, token.from),
        seat,
        geo.laneY,
        easeInOut(age / TokenMoveSeconds),
      );
      drawChip(grid, ctx, geo, point.x, point.y, token, sparks);
      continue;
    }
    drawChip(grid, ctx, geo, seat.x, seat.y, token, sparks);
    if (token.station === 'merged') {
      drawBurst(grid, geo, seat.x, seat.y, token.number * 7919, age - TokenMoveSeconds);
    }
  }
};

const drawAgent = (grid: Grid, ctx: FrameContext, geo: Geometry, agent: AgentRow): void => {
  const { display, state } = ctx;
  const own = developerColor(state, agent.developer);
  const seat = agentSeat(geo, agent);
  if (agent.finished !== null) {
    const gone = (display - agent.finished.display) / FadeOutSeconds;
    if (gone >= 1) {
      return;
    }
    grid.put(seat.x, seat.y, gone < 0.45 ? '✓' : KindGlyph[agent.kind], {
      bold: gone < 0.45,
      fg: mix(gone < 0.45 ? Palette.green : own, Palette.background, gone),
    });
    return;
  }
  const born = Math.min(1, Math.max(0, (display - agent.launchedDisplay) / 0.35));
  const held = agent.gate !== null;
  const picked = ctx.selected === agent.id;
  const color = mix(
    Palette.background,
    held && pulse(display, 4) > 0.5 ? Palette.amber : own,
    born,
  );
  const glyph = held ? HeldGlyph[agent.kind] : KindGlyph[agent.kind];
  const style = { bold: true, fg: picked ? Palette.white : color };
  const age = display - agent.movedDisplay;
  if (agent.from !== null && age < AgentMoveSeconds) {
    const point = along(
      agentSeat(geo, agent.from),
      seat,
      geo.trackY,
      easeInOut(age / AgentMoveSeconds),
    );
    if (point.onRail) {
      for (let step = 1; step <= TrailCells; step += 1) {
        const tx = point.x - point.direction * step;
        const { x } = agentSeat(geo, agent.from);
        if ((tx - x) * point.direction < 0) {
          break;
        }
        if (grid.charAt(tx, geo.trackY) !== '━' && grid.charAt(tx, geo.trackY) !== '▸') {
          continue;
        }
        grid.paint(tx, geo.trackY, 1, {
          bold: step < 3,
          fg: mix(own, Palette.track, step / (TrailCells + 1)),
        });
      }
    }
    grid.put(point.x, point.y, glyph, style);
    return;
  }
  grid.put(seat.x, seat.y, glyph, style);
};

/**
 * The transit map: eight stations in reading order, agents as dots on the track, work as tokens below it.
 */
export const drawFlow = (grid: Grid, ctx: FrameContext, y: number): void => {
  const geo = geometry(ctx, y);
  drawTrack(grid, ctx, geo);
  drawTokens(grid, ctx, geo);
  const agents = ctx.state.agents;
  for (const agent of agents) {
    if (agent.finished !== null) {
      drawAgent(grid, ctx, geo, agent);
    }
  }
  for (const agent of agents) {
    if (agent.finished === null) {
      drawAgent(grid, ctx, geo, agent);
    }
  }
};

/**
 * One line that says what a color and a shape mean.
 */
export const drawLegend = (grid: Grid, ctx: FrameContext, y: number): void => {
  const { state } = ctx;
  const left: Segment[] = [{ text: '  ' }];
  for (const developer of state.developers) {
    left.push(
      { fg: developerColor(state, developer.login), text: '▇ ' },
      { fg: Palette.text, text: `${developer.name}  ` },
    );
  }
  const used = grid.segments(0, y, left, ctx.cols);
  const sample =
    state.developers[0] === undefined
      ? Palette.muted
      : developerColor(state, state.developers[0].login);
  const kinds: Segment[] = (Object.keys(KindGlyph) as AgentKind[]).flatMap(kind => [
    { bold: true, fg: Palette.text, text: `${KindGlyph[kind]} ` },
    { fg: Palette.muted, text: `${KindVerb[kind]}  ` },
  ]);
  const extras: Segment[] = [
    { bold: true, fg: Palette.amber, text: '○ ' },
    { fg: Palette.muted, text: 'reading rules  ' },
    { fg: Palette.text, text: '[ 4] ' },
    { fg: Palette.muted, text: 'task  ' },
    { fg: sample, text: '▐' },
    { bg: sample, bold: true, fg: Palette.ink, text: '17' },
    { fg: sample, text: '▌ ' },
    { fg: Palette.muted, text: 'change  ' },
    { fg: Palette.fail, text: '▐' },
    { bg: Palette.fail, bold: true, fg: Palette.white, text: '17' },
    { fg: Palette.fail, text: '▌ ' },
    { fg: Palette.muted, text: 'tests failing  ' },
    { bold: true, fg: Palette.amber, text: '↯ ' },
    { fg: Palette.muted, text: 'collision  ' },
  ];
  const total = (parts: Segment[]): number =>
    parts.reduce((sum, part) => sum + width(part.text), 0);
  const room = ctx.cols - used - 2;
  const right =
    total(kinds) + total(extras) <= room
      ? [...kinds, ...extras]
      : total(kinds) <= room
        ? kinds
        : [];
  if (right.length > 0) {
    grid.segments(ctx.cols - total(right), y, right, total(right));
  }
};
