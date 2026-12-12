import type { FrameContext } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment } from './grid.ts';
import type { Dossier } from '../activity.ts';
import type { AgentRow } from '../state.ts';

import { frontierOf, StageName, ToolName } from '../activity.ts';
import { baseName } from '../state.ts';

import { fit, width } from './grid.ts';
import { developerColor, developerName, KindGlyph, ModelColor, Palette, tokens } from './theme.ts';

const StationSkill: Record<string, string> = {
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
 * The skill an agent is working in now, read from the station it last moved to.
 */
const nodeOf = (agent: AgentRow): string =>
  agent.station === 'fix' &&
  (agent.type === 'test-writer' || /\bCI\b|failing|red check/i.test(agent.description))
    ? 'pr-fixing-ci'
    : (StationSkill[agent.station] ?? 'backlog-working');

const span = (seconds: number): string => {
  const whole = Math.max(0, Math.round(seconds));
  return whole < 60
    ? `${whole}s`
    : `${Math.floor(whole / 60)}m${String(whole % 60).padStart(2, '0')}`;
};

/**
 * A short name for an agent: its shape, then the pull request or issue it works on.
 */
export const agentLabel = (agent: AgentRow, pulls: Record<number, { issue: null | number }> = {}): string => {
  // An agent on an issue goes by its pull request once one is open, as every other panel counts by pull request.
  const pull =
    agent.pullRequest ??
    (agent.issue === null
      ? null
      : (Object.entries(pulls).find(([, row]) => row.issue === agent.issue)?.[0] ?? null));
  const target = pull === null ? (agent.issue === null ? agent.id : `issue #${agent.issue}`) : `#${pull}`;
  return `${KindGlyph[agent.kind]} ${target}`;
};

/**
 * The context an agent holds, estimated from what it has read: the log carries the total only when it finishes.
 */
const contextTokens = (agent: AgentRow, dossier: Dossier | undefined): number =>
  18_000 +
  agent.toolCalls * 5_200 +
  (dossier?.rules.length ?? 0) * 2_400 +
  (dossier?.filesRead.length ?? 0) * 3_100;

const row = (
  grid: Grid,
  x: number,
  y: number,
  w: number,
  label: string,
  parts: Segment[],
): void => {
  grid.put(x, y, label.padEnd(10), { fg: Palette.faint });
  grid.segments(x + 10, y, parts, w - 10);
};

const list = (items: string[], room: number): string => {
  const names = items.map(baseName);
  let text = '';
  for (let index = 0; index < names.length; index += 1) {
    const next = text === '' ? names[index]! : `${text} · ${names[index]}`;
    const more = names.length - index - 1;
    if (next.length + (more > 0 ? ` +${more}`.length : 0) > room) {
      return `${text} +${names.length - index}`;
    }
    text = next;
  }
  return text;
};

/**
 * Renders everything under the hood of one agent: what it is, what launched it, what it read and wrote, and what it said last.
 */
export const drawInspector = (
  grid: Grid,
  ctx: FrameContext,
  rect: Rect,
  agent: AgentRow | undefined,
): void => {
  const { w, x } = rect;
  let y = rect.y;
  const last = rect.y + rect.h - 1;
  if (agent === undefined) {
    grid.put(x, y, fit('No agent has started yet. ↑↓ picks one once they do.', w), {
      fg: Palette.muted,
    });
    return;
  }
  const dossier = ctx.state.activity.dossiers[agent.id];
  const color = developerColor(ctx.state, agent.developer);
  const done = agent.finished !== null;
  grid.segments(
    x,
    y,
    [
      { bold: true, fg: color, text: `${KindGlyph[agent.kind]} ` },
      { bold: true, fg: Palette.title, text: agent.type },
      { text: '  ' },
      { bg: ModelColor(agent.model), bold: true, fg: Palette.ink, text: ` ${agent.model} ` },
      { fg: Palette.muted, text: ` ${dossier?.effort ?? 'medium'} effort` },
      { fg: color, text: `  ${developerName(ctx.state, agent.developer)}'s fleet` },
    ],
    w,
  );
  y += 1;
  const elapsed = (done ? agent.finished!.log : ctx.runClock) - agent.launchedLog;
  const launcher = dossier?.skill || 'pr-managing';
  const now = nodeOf(agent);
  row(grid, x, y, w, 'skill', [
    { fg: Palette.accent, text: launcher },
    ...(done || now === launcher
      ? []
      : [
          { fg: Palette.faint, text: ' → ' },
          { fg: Palette.title, text: now },
        ]),
    {
      fg: done ? Palette.green : Palette.muted,
      text: done ? `  done in ${span(elapsed)}` : `  ⏱ ${span(elapsed)}`,
    },
  ]);
  y += 1;
  const work = agent.pullRequest === null ? undefined : ctx.state.pullRequests[agent.pullRequest];
  row(grid, x, y, w, 'on', [
    {
      bold: true,
      fg: Palette.title,
      text:
        agent.pullRequest === null
          ? agent.issue === null
            ? ''
            : `issue #${agent.issue} `
          : `#${agent.pullRequest} `,
    },
    { fg: Palette.text, text: work?.title ?? agent.description },
  ]);
  y += 1;
  if (agent.progress !== null && y <= last) {
    const { state, step, steps } = agent.progress;
    const bar = Math.max(6, Math.min(14, w - 34));
    const filled = Math.round((step / Math.max(1, steps)) * bar);
    row(grid, x, y, w, 'step', [
      { fg: done ? Palette.muted : Palette.title, text: `${step}/${steps} ${state}  ` },
      { fg: done ? Palette.green : color, text: '▰'.repeat(filled) },
      { fg: Palette.track, text: '▱'.repeat(bar - filled) },
    ]);
    y += 1;
  }
  if (y <= last) {
    const rules = dossier?.rules ?? [];
    row(grid, x, y, w, 'rules', [
      { bold: true, fg: Palette.amber, text: `${rules.length} read  ` },
      { fg: Palette.muted, text: list(rules, w - 20) },
    ]);
    y += 1;
  }
  if (y <= last) {
    row(grid, x, y, w, 'read', [
      { fg: Palette.muted, text: list(dossier?.filesRead ?? [], w - 12) || 'nothing yet' },
    ]);
    y += 1;
  }
  if (y <= last) {
    const writes = dossier?.writes ?? [];
    row(grid, x, y, w, 'wrote', [
      {
        fg: writes.length === 0 ? Palette.faint : Palette.text,
        text:
          writes.length === 0
            ? 'nothing yet'
            : list(
                writes.map(write => `${write.file}${write.count > 1 ? ` ×${write.count}` : ''}`),
                w - 12,
              ),
      },
    ]);
    y += 1;
  }
  if (y <= last) {
    const hooks = agent.toolCalls * 2 + (dossier?.rules.length ?? 0);
    const frontier = frontierOf(dossier);
    const parts = [
      {
        fg: Palette.muted,
        text: `${dossier?.holds ?? 0} write${dossier?.holds === 1 ? '' : 's'} held`,
      },
    ];
    const stage = frontier === null ? '' : ` · at ${StageName[frontier]}`;
    // The stage is dropped, never cut, when the row has no room for it.
    const fits = 10 + parts.reduce((sum, part) => sum + width(part.text), 0) + width(stage) <= w;
    row(
      grid,
      x,
      y,
      w,
      'context',
      fits && stage !== '' ? [...parts, { fg: Palette.accent, text: stage }] : parts,
    );
    y += 1;
  }
  if (y <= last && dossier !== undefined) {
    const open = dossier.findings
      .map(id => ctx.state.activity.findings[id]!)
      .filter(finding => finding !== undefined);
    const fixed = open.filter(finding => finding.fixed !== null).length;
    if (open.length > 0) {
      const latest = open[open.length - 1]!;
      row(grid, x, y, w, 'findings', [
        {
          bold: true,
          fg: fixed === open.length ? Palette.green : Palette.amber,
          text: `${open.length} raised, ${fixed} fixed  `,
        },
        { fg: Palette.muted, text: `last: ${ToolName[latest.tool]} ${latest.rule}` },
      ]);
      y += 1;
    }
  }
  if (y < last) {
    grid.put(x, y, '─'.repeat(w), { fg: Palette.track });
    y += 1;
  }
  const said = agent.said.slice(0, Math.max(0, last - y + 1));
  for (const line of said) {
    if (y > last) {
      break;
    }
    grid.segments(
      x,
      y,
      [
        { fg: color, text: '› ' },
        { fg: ctx.display - line.display < 2 ? Palette.title : Palette.muted, text: line.text },
      ],
      w,
    );
    y += 1;
  }
  if (y <= last && !done && agent.tool !== '') {
    grid.segments(
      x,
      y,
      [
        { bold: true, fg: Palette.accent, text: `  ${agent.tool} ` },
        { fg: Palette.muted, text: baseName(agent.target) },
      ],
      w,
    );
  }
};
