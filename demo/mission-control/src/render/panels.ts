import type { FrameContext } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment } from './grid.ts';
import type { AgentRow, PullRequestRow } from '../state.ts';

import { baseName } from '../state.ts';

import { fit } from './grid.ts';
import {
  ActorColor,
  clock,
  mix,
  ModelColor,
  Palette,
  shortClock,
  SpinnerFrames,
  ToneColor,
} from './theme.ts';

const FadeSeconds = 2.5;

export const visibleAgents = (ctx: FrameContext): AgentRow[] => {
  const running = ctx.state.agents.filter(agent => agent.finished === null);
  const fading = ctx.state.agents.filter(
    agent => agent.finished !== null && ctx.display - agent.finished.display < FadeSeconds,
  );
  return [...running, ...fading];
};

const agentTarget = (agent: AgentRow): string =>
  agent.pullRequest === null
    ? agent.issue === null
      ? ''
      : `i#${agent.issue}`
    : `#${agent.pullRequest}`;

export const drawAgents = (grid: Grid, ctx: FrameContext, rect: Rect): void => {
  const agents = visibleAgents(ctx);
  const capacity = Math.floor(rect.h / 2);
  const shown = agents.slice(0, capacity);
  if (shown.length === 0) {
    grid.put(rect.x + 1, rect.y, fit('no agents running yet', rect.w - 2), { fg: Palette.faint });
    return;
  }
  shown.forEach((agent, index) => {
    const y = rect.y + index * 2;
    const x = rect.x + 1;
    const w = rect.w - 2;
    if (agent.finished === null) {
      const elapsed = ctx.runClock - agent.launchedLog;
      const frame =
        SpinnerFrames[(Math.floor(ctx.display * 12) + index * 3) % SpinnerFrames.length]!;
      const fresh = ctx.display - agent.launchedDisplay < 0.5;
      grid.segments(
        x,
        y,
        [
          { bold: true, fg: ModelColor(agent.model), text: `${frame} ` },
          { bold: true, fg: fresh ? '#ffffff' : Palette.agent, text: fit(agent.type, 19) },
          { fg: Palette.accent, text: fit(agentTarget(agent), 6) },
          { fg: ModelColor(agent.model), text: fit(agent.model, 7) },
          { fg: Palette.muted, text: shortClock(elapsed).padStart(6) },
        ],
        w,
      );
      const tool = agent.tool === '' ? 'starting' : agent.tool;
      grid.segments(
        x + 4,
        y + 1,
        [
          { bold: true, fg: Palette.text, text: `${tool} ` },
          {
            fg: Palette.muted,
            text:
              /[/.]/.test(agent.target) && !agent.target.includes(' ')
                ? baseName(agent.target)
                : agent.target,
          },
        ],
        w - 4,
      );
      return;
    }
    const finished = agent.finished;
    const fade = Math.min(1, (ctx.display - finished.display) / FadeSeconds);
    const ok = finished.status === 'completed';
    const color = mix(ok ? Palette.green : Palette.red, Palette.faint, fade);
    const textColor = mix(Palette.text, Palette.faint, Math.max(0.4, fade));
    grid.segments(
      x,
      y,
      [
        { bold: true, fg: color, text: ok ? '✓ ' : '✗ ' },
        { fg: textColor, text: fit(agent.type, 19) },
        { fg: textColor, text: fit(agentTarget(agent), 6) },
        { fg: color, text: fit(ok ? 'done' : finished.status, 7) },
        { fg: textColor, text: shortClock(finished.wallSeconds).padStart(6) },
      ],
      w,
    );
    grid.segments(
      x + 4,
      y + 1,
      [{ fg: mix(Palette.muted, Palette.faint, fade), text: agent.description }],
      w - 4,
    );
  });
  const running = agents.filter(agent => agent.finished === null).length;
  const idleY = rect.y + shown.length * 2;
  if (running === 0 && idleY < rect.y + rect.h) {
    grid.put(rect.x + 1, idleY, fit('no agent running · the session merges in order', rect.w - 2), {
      fg: Palette.muted,
    });
  }
  if (agents.length > shown.length) {
    grid.put(rect.x + 1, rect.y + rect.h - 1, `+${agents.length - shown.length} more`, {
      fg: Palette.muted,
    });
  }
};

const stackGlyph = (row: PullRequestRow): Segment => {
  if (row.merged) {
    return { bold: true, fg: Palette.green, text: '✓' };
  }
  if (row.checks === 'failing') {
    return { bold: true, fg: Palette.red, text: '✗' };
  }
  if (row.isDraft) {
    return { fg: Palette.muted, text: '◌' };
  }
  if (row.leftOpen) {
    return { fg: Palette.amber, text: '◍' };
  }
  return { bold: true, fg: row.isOwn ? Palette.you : Palette.teammate, text: '●' };
};

export const drawStacks = (grid: Grid, ctx: FrameContext, rect: Rect): void => {
  const rows = Object.values(ctx.state.pullRequests)
    .filter(
      row => !row.merged || (row.mergedDisplay !== null && ctx.display - row.mergedDisplay < 2.2),
    )
    .sort((a, b) => a.number - b.number);
  const byHead = new Map(rows.map(row => [row.head, row]));
  const roots = rows.filter(row => !byHead.has(row.base));
  const childrenOf = (parent: PullRequestRow): PullRequestRow[] =>
    rows.filter(row => row.base === parent.head);
  const lines: { prefix: string; row: PullRequestRow }[] = [];
  const walk = (row: PullRequestRow, prefix: string, last: boolean): void => {
    lines.push({ prefix: `${prefix}${last ? '└─ ' : '├─ '}`, row });
    const children = childrenOf(row);
    children.forEach((child, index) =>
      walk(child, `${prefix}${last ? '   ' : '│  '}`, index === children.length - 1),
    );
  };
  roots.forEach((row, index) => walk(row, '', index === roots.length - 1));

  const x = rect.x + 1;
  const w = rect.w - 2;
  grid.put(x, rect.y, 'main', { bold: true, fg: Palette.title });
  lines.slice(0, rect.h - 1).forEach((line, index) => {
    const y = rect.y + 1 + index;
    const { row } = line;
    const slideStart = Math.max(
      row.baseChangedDisplay ?? -10,
      row.base === 'main' ? -10 : (row.stages.rebase?.display ?? -10),
    );
    const slideAge = ctx.display - slideStart;
    const offset = slideAge >= 0 && slideAge < 0.8 ? Math.round((1 - slideAge / 0.8) * 8) : 0;
    const segments: Segment[] = [
      { fg: Palette.border, text: line.prefix },
      { text: ' '.repeat(offset) },
      { bold: true, fg: row.merged ? Palette.green : Palette.accent, text: `#${row.number} ` },
      stackGlyph(row),
      { text: ' ' },
    ];
    const partner = rows.find(
      other =>
        other !== row &&
        !other.merged &&
        !row.merged &&
        other.conflict !== '' &&
        other.conflict === row.conflict,
    );
    if (partner !== undefined) {
      segments.push({ bold: true, fg: Palette.amber, text: `↯ same file as #${partner.number}` });
    } else if (row.merged) {
      segments.push({ fg: Palette.green, text: 'merged' });
    } else if (slideAge >= 0 && slideAge < 4 && row.base !== 'main') {
      segments.push({ bold: true, fg: Palette.accent, text: '⤴ restacked' });
    } else if (row.base !== 'main') {
      segments.push({ fg: Palette.muted, text: 'stacked' });
    } else if (slideAge >= 0 && slideAge < 4) {
      segments.push({ bold: true, fg: Palette.accent, text: '⤴ re-parented to main' });
    } else {
      segments.push({ fg: Palette.faint, text: fit(row.title, 40).trimEnd() });
    }
    grid.segments(x, y, segments, w);
  });
};

export const drawActivity = (grid: Grid, ctx: FrameContext, rect: Rect): void => {
  const x = rect.x + 1;
  const w = rect.w - 2;
  ctx.state.feed.slice(0, rect.h).forEach((entry, index) => {
    const y = rect.y + index;
    const age = ctx.runClock - entry.log;
    const fresh = index === 0 && age < ctx.factor * 0.6;
    const parts: Segment[] = [
      { fg: fresh ? Palette.amber : Palette.faint, text: `${clock(entry.log)}  ` },
      ...entry.parts.map(part => ({
        bold: fresh,
        fg: index > 9 ? mix(ToneColor[part.tone], Palette.faint, 0.5) : ToneColor[part.tone],
        text: part.text,
      })),
    ];
    grid.segments(x, y, parts, w);
  });
};

const KnownHooks = ['checkout-selection', 'pr-claim-gate', 'write-scope'];

export const guardStops = (ctx: FrameContext): number =>
  Object.values(ctx.state.guards).reduce((sum, row) => sum + row.deny + row.hold, 0);

export const drawGuardrails = (grid: Grid, ctx: FrameContext, rect: Rect): void => {
  const x = rect.x + 1;
  const w = rect.w - 2;
  const hooks = [...new Set([...KnownHooks, ...Object.keys(ctx.state.guards)])];
  const chips: Segment[] = [];
  hooks.forEach((hook, index) => {
    const row = ctx.state.guards[hook];
    if (index > 0) {
      chips.push({ fg: Palette.faint, text: '   ' });
    }
    if (row === undefined) {
      chips.push({ fg: Palette.faint, text: `⊘ ${hook} ` }, { fg: Palette.faint, text: 'armed' });
      return;
    }
    const stops = row.deny + row.hold;
    const hot = ctx.display - row.lastDisplay < 1;
    const color = row.deny > 0 ? Palette.red : Palette.amber;
    chips.push(
      {
        bg: hot ? mix(Palette.background, color, 0.75) : undefined,
        bold: true,
        fg: hot ? '#ffffff' : color,
        text: `⊘ ${hook} `,
      },
      { bold: true, fg: color, text: `${stops}× ` },
      { fg: Palette.text, text: row.last },
    );
  });
  grid.segments(x, rect.y, chips, w);

  if (ctx.state.blocked.length > 0) {
    const text = ` WAITING ON A HUMAN · ${ctx.state.blocked.join(', ')} `;
    grid.paint(rect.x, rect.y + 1, rect.w, { bg: Palette.red });
    grid.put(x, rect.y + 1, fit(text, w), { bg: Palette.red, bold: true, fg: '#ffffff' });
    return;
  }
  const decision = ctx.state.decisions[ctx.state.decisions.length - 1];
  if (decision === undefined) {
    grid.put(x, rect.y + 1, fit('every push, force push and write passes these hooks first', w), {
      fg: Palette.faint,
    });
  } else {
    grid.segments(
      x,
      rect.y + 1,
      [
        { bold: true, fg: Palette.agent, text: 'autopilot ' },
        { fg: Palette.text, text: `chose "${decision.chosen}" ` },
        { fg: Palette.muted, text: `for ${decision.question}` },
      ],
      w,
    );
  }
};

export const actorLegend = (): Segment[] => [
  { fg: ActorColor.you, text: '■ ' },
  { fg: Palette.muted, text: 'you  ' },
  { fg: ActorColor.teammate, text: '■ ' },
  { fg: Palette.muted, text: 'teammate  ' },
  { fg: ActorColor.agent, text: '■ ' },
  { fg: Palette.muted, text: 'agent' },
];
