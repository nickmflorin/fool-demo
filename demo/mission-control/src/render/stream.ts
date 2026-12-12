import type { FrameContext } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment } from './grid.ts';
import type { AgentRow } from '../state.ts';

import { baseName } from '../state.ts';

import { panel } from './chrome.ts';
import { chars, clip, fit, width } from './grid.ts';
import { nowSegments } from './progress.ts';
import {
  clock,
  developerColor,
  developerName,
  KindGlyph,
  KindVerb,
  mix,
  Palette,
  pulse,
} from './theme.ts';

const TypeRate = 48;
const LingerSeconds = 3.2;

const targetOf = (agent: AgentRow): string =>
  agent.pullRequest === null
    ? agent.issue === null
      ? ''
      : `i${agent.issue}`
    : `#${agent.pullRequest}`;

/**
 * The agents the stream lists: everyone working, newest talk first, then the ones that finished, latest first. A
 * finished agent fades to a dim row and stays while there is room, so the panel never empties between bursts.
 */
export const streamAgents = (ctx: Pick<FrameContext, 'display' | 'state'>): AgentRow[] =>
  [...ctx.state.agents].sort(
    (a, b) =>
      Number(a.finished !== null) - Number(b.finished !== null) ||
      (a.finished !== null && b.finished !== null
        ? b.finished.display - a.finished.display
        : Math.floor(b.spokeDisplay / 2) - Math.floor(a.spokeDisplay / 2) ||
          b.launchedDisplay - a.launchedDisplay) ||
      a.id.localeCompare(b.id),
  );

const typed = (text: string, age: number): { text: string; typing: boolean } => {
  const shown = Math.floor(Math.max(0, age) * TypeRate);
  const list = chars(text);
  return shown >= list.length
    ? { text, typing: false }
    : { text: list.slice(0, shown).join(''), typing: true };
};

const stepBar = (agent: AgentRow, color: string): Segment[] => {
  const progress = agent.progress;
  if (progress === null) {
    return [];
  }
  const steps = Math.max(1, Math.min(8, progress.steps));
  const done = Math.min(steps, progress.step);
  return [
    { fg: color, text: '▰'.repeat(done) },
    { fg: Palette.rail, text: '▱'.repeat(steps - done) },
  ];
};

const toolLine = (tool: string, target: string): Segment[] =>
  tool === ''
    ? [{ fg: Palette.faint, text: target }]
    : [
        { fg: Palette.muted, text: `${tool} ` },
        {
          fg: Palette.faint,
          text: /[/.]/.test(target) && !target.includes(' ') ? baseName(target) : target,
        },
      ];

const drawRow = (grid: Grid, ctx: FrameContext, rect: Rect, y: number, agent: AgentRow): void => {
  const { display, state } = ctx;
  const x = rect.x + 2;
  const w = rect.w - 4;
  const own = developerColor(state, agent.developer);
  const picked = ctx.selected === agent.id;
  const done = agent.finished !== null;
  const gone = done ? Math.min(1, (display - agent.finished!.display) / LingerSeconds) : 0;
  const tint = (color: string): string => mix(color, Palette.background, gone * 0.62);
  if (picked) {
    grid.paint(rect.x + 1, y, rect.w - 2, { bg: Palette.panel });
    grid.paint(rect.x + 1, y + 1, rect.w - 2, { bg: Palette.panel });
    grid.put(rect.x + 1, y, '▶', { bold: true, fg: Palette.white });
  }
  grid.put(x, y, done ? '✓' : KindGlyph[agent.kind], {
    bold: true,
    fg: tint(done ? Palette.green : own),
  });
  grid.put(x + 2, y, fit(targetOf(agent), 4), { bold: true, fg: tint(own) });
  const said = agent.said[0];
  const textX = x + 7;
  const room = w - 7;
  if (said === undefined) {
    grid.put(textX, y, fit(agent.description, room), { fg: tint(Palette.muted) });
  } else {
    const age = display - said.display;
    const line = typed(clip(said.text, room - 1), done ? 99 : age);
    const fresh = Math.max(0, 1 - Math.max(0, age - 1.2) / 2.5);
    const end = grid.put(textX, y, line.text, {
      bold: !done && fresh > 0.6,
      fg: tint(mix(Palette.muted, Palette.white, done ? 0 : fresh)),
    });
    if (line.typing && pulse(display, 6) > 0.3) {
      grid.put(end, y, '▌', { fg: own });
    }
  }

  if (done) {
    const minutes = Math.max(1, Math.round(agent.finished!.wallSeconds / 60));
    grid.put(textX, y + 1, fit(`done in ${minutes} min · ${agent.toolCalls} tool calls`, room), {
      fg: tint(Palette.faint),
    });
    return;
  }
  const gate = agent.gate;
  const state2 =
    gate === null ? (agent.progress?.state ?? 'starting') : `▣ rules ${gate.read}/${gate.total}`;
  const minutes = Math.max(0, Math.floor((ctx.runClock - agent.launchedLog) / 60));
  const right: Segment[] = [
    ...stepBar(agent, own),
    { bold: gate !== null, fg: gate === null ? Palette.muted : Palette.amber, text: ` ${state2}` },
    { fg: Palette.faint, text: ` ${String(minutes).padStart(2)}m` },
  ];
  const rightW = right.reduce((sum, part) => sum + width(part.text), 0);
  const toolRoom = Math.max(0, room - rightW - 2);
  if (gate === null) {
    grid.segments(textX, y + 1, toolLine(agent.tool, agent.target), toolRoom);
  } else {
    // The held write stays on the row until the gate lets it through, whatever rule the agent is reading meanwhile.
    const waiting = ' waiting';
    grid.segments(
      textX,
      y + 1,
      [
        { bold: true, fg: Palette.amber, text: `${gate.tool} ` },
        {
          fg: Palette.text,
          text: clip(
            baseName(gate.file),
            Math.max(4, toolRoom - width(gate.tool) - 1 - width(waiting)),
          ),
        },
        { fg: Palette.amber, text: waiting },
      ],
      toolRoom,
    );
  }
  grid.segments(rect.x + rect.w - 2 - rightW, y + 1, right, rightW);
};

const drawFocus = (grid: Grid, ctx: FrameContext, rect: Rect, agent: AgentRow): void => {
  const { display, state } = ctx;
  const own = developerColor(state, agent.developer);
  const x = rect.x + 2;
  const w = rect.w - 4;
  panel(
    grid,
    rect,
    [
      { bold: true, fg: own, text: `${KindGlyph[agent.kind]} ` },
      { bold: true, fg: Palette.title, text: `${developerName(state, agent.developer)}'s agent ` },
      { bold: true, fg: own, text: `${KindVerb[agent.kind]} ${targetOf(agent)}` },
      { fg: Palette.muted, text: `  ${agent.type} · ${agent.model}` },
    ],
    { fg: own },
  );
  let y = rect.y + 1;
  const bottom = rect.y + rect.h - 2;
  grid.put(x, y, fit(agent.description, w), { fg: Palette.text });
  y += 1;

  const progress = agent.progress;
  if (progress !== null && y < bottom) {
    const parts: Segment[] = [];
    for (let step = 1; step <= progress.steps; step += 1) {
      const name = agent.stepNames[step] ?? `step ${step}`;
      const current = step === progress.step && agent.finished === null;
      const past = step < progress.step || agent.finished !== null;
      parts.push(
        {
          bold: true,
          fg: past ? Palette.green : current ? own : Palette.faint,
          text: past ? '✓ ' : current ? '▶ ' : '· ',
        },
        {
          bold: current,
          fg: current ? Palette.white : past ? Palette.muted : Palette.faint,
          text: `${name}  `,
        },
      );
    }
    grid.segments(x, y, parts, w);
    y += 1;
  }
  if (agent.gate !== null && y < bottom) {
    grid.segments(
      x,
      y,
      [
        { bg: Palette.amber, bold: true, fg: Palette.ink, text: '▣ BLOCKED ' },
        {
          fg: Palette.amber,
          text: ` reading rule ${Math.min(agent.gate.total, agent.gate.read + 1)} of ${agent.gate.total} before it may write ${baseName(agent.gate.file)}`,
        },
      ],
      w,
    );
    y += 1;
  }

  // While the gate holds a write, that write leads the list, marked as waiting, above the rule reads beneath it.
  const calls =
    agent.gate === null
      ? agent.tools
      : [
          {
            display,
            target: `${baseName(agent.gate.file)}   waiting for the rules`,
            tool: agent.gate.tool,
          },
          ...agent.tools,
        ];
  const toolRows = Math.min(calls.length, Math.max(2, Math.floor((bottom - y) / 3)));
  const saidRows = Math.max(0, bottom - y - 2 - toolRows - 1);
  if (y < bottom) {
    grid.put(x, y, 'WHAT IT SAID', { bold: true, fg: Palette.muted });
    y += 1;
  }
  const lines = agent.said.slice(0, saidRows).reverse();
  lines.forEach((said, index) => {
    const newest = index === lines.length - 1;
    const line =
      newest && agent.finished === null
        ? typed(clip(said.text, w - 3), display - said.display)
        : { text: clip(said.text, w - 3), typing: false };
    grid.put(x, y, newest ? '▸' : '·', { bold: newest, fg: newest ? own : Palette.faint });
    const end = grid.put(x + 2, y, line.text, {
      bold: newest,
      fg: newest ? Palette.white : Palette.muted,
    });
    if (line.typing && pulse(display, 6) > 0.3) {
      grid.put(end, y, '▌', { fg: own });
    }
    y += 1;
  });
  y = Math.max(y, bottom - 1 - toolRows - 1);
  if (toolRows > 0 && y < bottom) {
    grid.put(x, y, 'LATEST TOOL CALLS', { bold: true, fg: Palette.muted });
    y += 1;
    calls.slice(0, toolRows).forEach((tool, index) => {
      if (y >= bottom) {
        return;
      }
      grid.segments(
        x,
        y,
        [
          {
            bold: index === 0,
            fg: index === 0 ? Palette.text : Palette.muted,
            text: fit(tool.tool, 6),
          },
          { fg: index === 0 ? Palette.muted : Palette.faint, text: ` ${tool.target}` },
        ],
        w,
      );
      y += 1;
    });
  }
  grid.segments(
    x,
    bottom,
    [
      { bold: true, fg: Palette.title, text: 'esc' },
      { fg: Palette.muted, text: ' closes   ' },
      { bold: true, fg: Palette.title, text: '↑↓' },
      { fg: Palette.muted, text: ' another agent   ' },
      { fg: Palette.faint, text: `${agent.toolCalls} tool calls so far` },
    ],
    w,
  );
};

/**
 * Every working agent, what it is saying right now and its latest tool call, or one agent expanded.
 */
export const drawStream = (grid: Grid, ctx: FrameContext, rect: Rect): void => {
  const agents = streamAgents(ctx);
  const focus = ctx.focused ? ctx.state.agents.find(agent => agent.id === ctx.selected) : undefined;
  if (focus !== undefined) {
    drawFocus(grid, ctx, rect, focus);
    return;
  }
  const working = agents.filter(agent => agent.finished === null).length;
  panel(grid, rect, [
    { bold: true, fg: Palette.title, text: 'AGENTS' },
    ...(ctx.state.agentsLaunched === 0
      ? [{ fg: Palette.faint, text: '  none launched yet' }]
      : working === 0
        ? [{ fg: Palette.faint, text: `  0 of ${ctx.state.agentsLaunched} working right now` }]
        : [
            { fg: Palette.muted, text: ` ${working} of ${ctx.state.agentsLaunched}  ` },
            ...nowSegments(ctx.state, true, true),
          ]),
  ]);
  const capacity = Math.floor((rect.h - 2) / 2);
  let shown = agents.slice(0, capacity);
  const picked = agents.findIndex(agent => agent.id === ctx.selected);
  if (picked >= capacity) {
    shown = [...agents.slice(0, capacity - 1), agents[picked]!];
  }
  shown.forEach((agent, index) => drawRow(grid, ctx, rect, rect.y + 1 + index * 2, agent));
  if (agents.length === 0) {
    grid.put(rect.x + 2, rect.y + 1, fit('No agent is working yet', rect.w - 4), {
      fg: Palette.faint,
    });
  }
  const more = working - shown.filter(agent => agent.finished === null).length;
  if (more > 0) {
    const text = ` +${more} more working `;
    grid.put(rect.x + rect.w - 2 - width(text), rect.y + rect.h - 1, text, { fg: Palette.muted });
  }
};
