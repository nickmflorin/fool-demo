import type { CiRunRow, ReviewCard, TabActivity } from '../activity.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment, Style } from './grid.ts';
import type { AgentRow, PullRequestRow } from '../state.ts';
import type { FrameContext, PanelId } from './context.ts';

import { laneOf } from '../state.ts';

import { drawBoard } from './board.ts';
import { drawCaption, drawFooter, drawHeader } from './chrome.ts';
import { ciFocus, drawCi, drawCiRun } from './ci.ts';
import { drawCodePipeline } from './codepipe.ts';
import { isOpen, PanelIds, PanelNames, shownPanel } from './context.ts';
import { drawCounters } from './counters.ts';
import { fit, width } from './grid.ts';
import { agentLabel, drawInspector } from './inspector.ts';
import { drawProgress } from './progress.ts';
import { drawSkillFlow, nodeOf } from './skillflow.ts';
import { streamAgents } from './stream.ts';
import { drawStory } from './story.ts';
import { drawSystem } from './system.ts';
import { drawTeam } from './team.ts';
import { developerColor, developerName, KindGlyph, mix, Palette, shortClock } from './theme.ts';

export interface Tab {
  bad?: boolean;
  label: string;
}

/**
 * Where every panel sits, and the region the desk fills. Below 140 columns the developers panel gives way.
 */
export interface DeskLayout {
  bottom: number;
  hidden: PanelId[];
  rects: Partial<Record<PanelId, Rect>>;
  top: number;
}

const tall = (rows: number): boolean => rows >= 40;

/**
 * Defines the story column's width: about a third of the screen, never narrower than its steps read at.
 */
export const storyWidth = (cols: number): number => Math.max(38, Math.round(cols * 0.3));

/**
 * Lays the story out as a full-height column on the right, and the other panels in the width left beside it. On a
 * narrow screen the story keeps its width and the other panels give way.
 */
export const deskLayout = (cols: number, rows: number): DeskLayout => {
  const storyW = storyWidth(cols);
  const rest = panelsLayout(cols - storyW, rows);
  return {
    ...rest,
    rects: {
      ...rest.rects,
      story: { h: rest.bottom - rest.top, w: storyW, x: cols - storyW, y: rest.top },
    },
  };
};

const panelsLayout = (cols: number, rows: number): DeskLayout => {
  const top = tall(rows) ? 4 : 3;
  const bottom = rows - 2;
  const h = bottom - top;
  const rects: Partial<Record<PanelId, Rect>> = {};
  if (cols >= 140) {
    const aH = Math.max(13, Math.min(17, Math.round(h * 0.45)));
    const inspW = Math.max(48, Math.round(cols * 0.36));
    rects.flow = { h: aH, w: cols - inspW, x: 0, y: top };
    rects.inspector = { h: aH, w: inspW, x: cols - inspW, y: top };
    const rest = h - aH;
    const bH = Math.ceil(rest * 0.55);
    const codeW = Math.round(cols * 0.42);
    const midW = Math.round(cols * 0.29);
    rects.code = { h: bH, w: codeW, x: 0, y: top + aH };
    rects.pulls = { h: bH, w: midW, x: codeW, y: top + aH };
    rects.reviews = { h: bH, w: cols - codeW - midW, x: codeW + midW, y: top + aH };
    // The bottom row gives the developers table the width its counts need, taken from the system panel.
    const sysW = Math.round(cols * 0.37);
    const ciW = Math.round(cols * 0.29);
    rects.system = { h: rest - bH, w: sysW, x: 0, y: top + aH + bH };
    rects.ci = { h: rest - bH, w: ciW, x: sysW, y: top + aH + bH };
    rects.team = { h: rest - bH, w: cols - sysW - ciW, x: sysW + ciW, y: top + aH + bH };
    return { bottom, hidden: [], rects, top };
  }
  const aH = Math.max(12, Math.min(14, Math.round(h * 0.42)));
  rects.flow = { h: aH, w: cols, x: 0, y: top };
  const rest = h - aH;
  const bH = Math.ceil(rest * 0.55);
  if (cols < 100) {
    // Too narrow for three panels a row: two a row, and the system, CI and developers panels give way.
    const half = Math.floor(cols / 2);
    rects.inspector = { h: bH, w: half, x: 0, y: top + aH };
    rects.pulls = { h: bH, w: cols - half, x: half, y: top + aH };
    rects.code = { h: rest - bH, w: half, x: 0, y: top + aH + bH };
    rects.reviews = { h: rest - bH, w: cols - half, x: half, y: top + aH + bH };
    return { bottom, hidden: ['system', 'ci', 'team'], rects, top };
  }
  const third = Math.floor(cols / 3);
  rects.inspector = { h: bH, w: third, x: 0, y: top + aH };
  rects.code = { h: bH, w: third, x: third, y: top + aH };
  rects.pulls = { h: bH, w: cols - 2 * third, x: 2 * third, y: top + aH };
  rects.system = { h: rest - bH, w: third, x: 0, y: top + aH + bH };
  rects.ci = { h: rest - bH, w: third, x: third, y: top + aH + bH };
  rects.reviews = { h: rest - bH, w: cols - 2 * third, x: 2 * third, y: top + aH + bH };
  return { bottom, hidden: ['team'], rects, top };
};

/**
 * The panels this size shows, in focus order.
 */
export const shownPanels = (cols: number, rows: number): PanelId[] => {
  const { hidden } = deskLayout(cols, rows);
  return PanelIds.filter(id => !hidden.includes(id));
};

/**
 * The agent the inspector shows: the one picked, else the newest one working, else the last to finish.
 */
export const selectedAgent = (ctx: FrameContext): AgentRow | undefined => {
  const agents = ctx.state.agents.filter(agent => agent.launchedDisplay <= ctx.display);
  return (
    agents.find(agent => agent.id === ctx.selected) ??
    streamAgents(ctx).find(agent => agent.finished === null) ??
    [...agents].sort((a, b) => (b.finished?.display ?? 0) - (a.finished?.display ?? 0))[0]
  );
};

/**
 * The labels with a repeat numbered, so two writers on one pull request read "#17" and "#17 · 2".
 */
const distinctLabels = (labels: readonly string[]): string[] =>
  labels.map((label, index) => {
    const seen = labels.slice(0, index).filter(other => other === label).length;
    return seen === 0 ? label : `${label} · ${seen + 1}`;
  });

export const writers = (ctx: Pick<FrameContext, 'state'>): AgentRow[] =>
  ctx.state.agents.filter(agent => (ctx.state.activity.dossiers[agent.id]?.writes.length ?? 0) > 0);

/**
 * When an agent last wrote or had a finding on its writes, or 0.
 */
const lastWrite = (ctx: FrameContext, agent: AgentRow): number => {
  const dossier = ctx.state.activity.dossiers[agent.id];
  if (dossier === undefined) {
    return 0;
  }
  const findings = dossier.findings
    .map(id => ctx.state.activity.findings[id])
    .flatMap(row => (row === undefined ? [] : [row.fixed?.display ?? row.raisedDisplay]));
  return Math.max(
    0,
    ...dossier.writes.map(write => write.writtenDisplay ?? write.heldDisplay ?? 0),
    ...findings,
  );
};

const pullRows = (ctx: FrameContext): PullRequestRow[] =>
  Object.values(ctx.state.pullRequests).sort((a, b) => a.number - b.number);

const VerdictGlyph: Record<ReviewCard['verdict'], string> = {
  APPROVE: '✓',
  COMMENT: '◆',
  REQUEST_CHANGES: '✗',
};

/**
 * The tabs a panel carries. A panel that shows one of many things has one tab per thing.
 */
export const panelTabs = (id: PanelId, ctx: FrameContext): Tab[] => {
  const { activity } = ctx.state;
  switch (id) {
    case 'ci':
      return [
        { label: 'Latest' },
        ...ciPulls(activity.ciRuns).map(run => ({
          bad: run.state === 'failed',
          label: `#${run.pullRequest}`,
        })),
      ];
    case 'code':
      return [
        { label: 'selected' },
        ...distinctLabels(writers(ctx).map(agentLabel)).map(label => ({ label })),
      ];
    case 'pulls':
      return [
        { label: 'All' },
        ...pullRows(ctx).map(row => ({ bad: row.checks === 'failing', label: `#${row.number}` })),
      ];
    case 'reviews':
      return activity.reviewCards.map(card => ({
        bad: card.verdict === 'REQUEST_CHANGES',
        label: `#${card.pullRequest} ${VerdictGlyph[card.verdict]}`,
      }));
    case 'system':
      return [{ label: 'System' }, { label: 'Log' }];
    case 'team':
      return [
        { label: 'All' },
        ...ctx.state.developers.map(developer => ({ label: developer.name.split(' ')[0]! })),
      ];
    default:
      return [];
  }
};

export const tabIndex = (id: PanelId, ctx: FrameContext): number => {
  const count = panelTabs(id, ctx).length;
  const wanted = ctx.desk.tabs[id] ?? (id === 'reviews' ? count - 1 : 0);
  return count === 0 ? 0 : Math.max(0, Math.min(count - 1, wanted));
};

const ActivityOf: Partial<Record<PanelId, TabActivity>> = {
  ci: 'ci',
  code: 'code',
  inspector: 'agents',
  pulls: 'prs',
  reviews: 'reviews',
  system: 'log',
};

/**
 * Seconds a panel's dot stays after something new arrives in it.
 */
const BadgeSeconds = 4;

/**
 * The panel's news dot, or null when nothing new arrived.
 */
export const panelNews = (id: PanelId, ctx: FrameContext): null | { bad: boolean } => {
  const key = ActivityOf[id];
  const news = key === undefined ? undefined : ctx.state.activity.tabs[key];
  if (news === undefined) {
    return null;
  }
  const age = ctx.display - news.display;
  return age >= 0 && age < BadgeSeconds ? { bad: news.bad } : null;
};

/**
 * The spans of the tab strip in a panel's title bar, so a click can find the tab under it.
 */
export interface TabSpan {
  index: number;
  w: number;
  x: number;
}

/**
 * Draws a panel's frame: its title and tab strip set into the top edge, lit when it has focus.
 */
const drawFrame = (
  grid: Grid,
  ctx: FrameContext,
  id: PanelId,
  rect: Rect,
  tabs: Tab[],
  active: number,
): TabSpan[] => {
  const focused = ctx.desk.focus === id;
  const edge: Style = { bold: focused, fg: focused ? Palette.accent : Palette.rail };
  const { h, w, x, y } = rect;
  grid.hit(
    x,
    y,
    w,
    h,
    { kind: 'panel', panel: id },
    focused
      ? `${PanelNames[id].title.toLowerCase()} · double-click its title to zoom`
      : `focus ${PanelNames[id].title.toLowerCase()}`,
  );
  grid.put(x, y, `╭${'─'.repeat(Math.max(0, w - 2))}╮`, edge);
  for (let row = y + 1; row < y + h - 1; row += 1) {
    grid.put(x, row, '│', edge);
    grid.put(x + w - 1, row, '│', edge);
  }
  grid.put(x, y + h - 1, `╰${'─'.repeat(Math.max(0, w - 2))}╯`, edge);
  const news = focused ? null : panelNews(id, ctx);
  const title: Segment[] = [
    { text: ' ' },
    {
      bg: focused ? Palette.accent : undefined,
      bold: true,
      fg: focused ? Palette.ink : Palette.title,
      text: PanelNames[id].title,
    },
    ...(news === null
      ? []
      : [
          {
            bold: true,
            fg: news.bad ? Palette.red : Palette.amber,
            text: ' ●',
          },
        ]),
    { text: ' ' },
  ];
  let cursor = x + 2;
  const titleStart = cursor;
  cursor = grid.segments(cursor, y, title, w - 4);
  grid.hit(
    titleStart,
    y,
    cursor - titleStart,
    1,
    { kind: 'title', panel: id },
    isOpen(ctx.desk) ? 'click to go back to the grid' : 'click to open this panel',
  );
  const spans: TabSpan[] = [];
  if (tabs.length === 0) {
    return spans;
  }
  // The tab strip: a window of tabs around the open one, with ‹ › when some do not fit.
  const room = x + w - 2 - cursor - 1;
  const widths = tabs.map(tab => width(tab.label) + 2);
  let from = active;
  let to = active;
  let used = widths[active]!;
  while (true) {
    const left = from > 0 && used + widths[from - 1]! + 2 <= room;
    if (left) {
      from -= 1;
      used += widths[from]!;
    }
    const right = to < tabs.length - 1 && used + widths[to + 1]! + 2 <= room;
    if (right) {
      to += 1;
      used += widths[to]!;
    }
    if (!left && !right) {
      break;
    }
  }
  if (from > 0) {
    cursor = grid.put(cursor, y, '‹', { fg: Palette.muted });
  }
  for (let index = from; index <= to; index += 1) {
    const tab = tabs[index]!;
    const open = index === active;
    const style: Style = open
      ? { bg: focused ? Palette.title : Palette.muted, bold: true, fg: Palette.ink }
      : { bg: Palette.panel, fg: tab.bad === true ? Palette.red : Palette.muted };
    spans.push({ index, w: widths[index]!, x: cursor });
    grid.hit(
      cursor,
      y,
      widths[index]!,
      1,
      { index, kind: 'tab', panel: id },
      `show ${tab.label.trim()}`,
    );
    cursor = grid.put(cursor, y, ` ${tab.label} `, style);
  }
  if (to < tabs.length - 1) {
    grid.put(cursor, y, '›', { fg: Palette.muted });
  }
  return spans;
};

const inner = (rect: Rect): Rect => ({
  h: rect.h - 2,
  w: rect.w - 4,
  x: rect.x + 2,
  y: rect.y + 1,
});

const LaneName: Record<string, { color: string; text: string }> = {
  changes: { color: Palette.amber, text: 'changes' },
  ci: { color: Palette.violet, text: 'CI' },
  draft: { color: Palette.muted, text: 'draft' },
  merged: { color: Palette.green, text: 'merged' },
  ready: { color: Palette.green, text: 'ready' },
  review: { color: Palette.accent, text: 'review' },
};

const ChecksGlyph: Record<string, Segment> = {
  failing: { fg: Palette.red, text: '✗ checks' },
  none: { fg: Palette.faint, text: '· checks' },
  passing: { fg: Palette.green, text: '✓ checks' },
  pending: { fg: Palette.amber, text: '◌ checks' },
};

const drawPulls = (grid: Grid, ctx: FrameContext, rect: Rect, tab: number): void => {
  const rows = pullRows(ctx);
  const { w, x } = rect;
  let y = rect.y;
  const last = rect.y + rect.h - 1;
  if (rows.length === 0) {
    grid.put(x, y, fit('No pull request is open yet.', w), { fg: Palette.muted });
    return;
  }
  if (tab === 0) {
    const order = [...rows].sort(
      (a, b) => Number(a.merged) - Number(b.merged) || b.number - a.number,
    );
    for (const row of order) {
      if (y > last) {
        break;
      }
      const lane = LaneName[laneOf(row)]!;
      grid.hit(
        x,
        y,
        w,
        1,
        { index: rows.indexOf(row) + 1, kind: 'tab', panel: 'pulls' },
        `open #${row.number}`,
      );
      grid.segments(
        x,
        y,
        [
          { bold: true, fg: Palette.title, text: `#${row.number} ` },
          { bg: lane.color, bold: true, fg: Palette.ink, text: ` ${lane.text} `.padEnd(9) },
          { text: ' ' },
          {
            ...(ChecksGlyph[row.checks] ?? ChecksGlyph.none!),
            text: (ChecksGlyph[row.checks] ?? ChecksGlyph.none!).text.slice(0, 1),
          },
          { fg: row.merged ? Palette.faint : Palette.text, text: ` ${row.title}` },
        ],
        w,
      );
      y += 1;
    }
    return;
  }
  const row = rows[tab - 1]!;
  const lane = LaneName[laneOf(row)]!;
  grid.segments(
    x,
    y,
    [
      { bold: true, fg: Palette.title, text: `#${row.number} ` },
      { fg: Palette.text, text: row.title },
    ],
    w,
  );
  y += 1;
  const facts: Segment[][] = [
    [
      { bg: lane.color, bold: true, fg: Palette.ink, text: ` ${lane.text} ` },
      { text: '  ' },
      ChecksGlyph[row.checks] ?? ChecksGlyph.none!,
      { fg: Palette.muted, text: `  review ${row.review.replace('-', ' ')}` },
    ],
    [
      { fg: Palette.muted, text: `${row.head} → ${row.base}` },
      ...(row.queuePosition === null
        ? []
        : [{ fg: Palette.green, text: `  merge train ${row.queuePosition}` }]),
    ],
    [
      {
        fg: row.unresolvedThreads > 0 ? Palette.amber : Palette.muted,
        text: `${row.unresolvedThreads} open thread${row.unresolvedThreads === 1 ? '' : 's'}`,
      },
    ],
  ];
  for (const parts of facts) {
    if (y > last) {
      return;
    }
    grid.segments(x, y, parts, w);
    y += 1;
  }
  const working = ctx.state.agents.filter(
    agent => agent.pullRequest === row.number && agent.finished === null,
  );
  for (const agent of working) {
    if (y > last) {
      return;
    }
    grid.segments(
      x,
      y,
      [
        {
          bold: true,
          fg: developerColor(ctx.state, agent.developer),
          text: `${KindGlyph[agent.kind]} `,
        },
        { fg: Palette.text, text: `${agent.type} ` },
        { fg: Palette.muted, text: `in ${nodeOf(agent)}` },
      ],
      w,
    );
    y += 1;
  }
};

const OutcomeStyle: Record<string, Segment> = {
  declined: { bold: true, fg: Palette.violet, text: '↶ declined' },
  fixed: { bold: true, fg: Palette.green, text: '✓ fixed' },
  open: { bold: true, fg: Palette.amber, text: '◌ left open' },
};

const drawReviews = (grid: Grid, ctx: FrameContext, rect: Rect, tab: number): void => {
  const card = ctx.state.activity.reviewCards[tab];
  const { w, x } = rect;
  let y = rect.y;
  const last = rect.y + rect.h - 1;
  if (card === undefined) {
    grid.put(x, y, fit('No review has been posted yet.', w), { fg: Palette.muted });
    return;
  }
  const verdict =
    card.verdict === 'APPROVE'
      ? { bg: Palette.green, text: ' APPROVED ' }
      : card.verdict === 'REQUEST_CHANGES'
        ? { bg: Palette.red, text: ' CHANGES REQUESTED ' }
        : { bg: Palette.accent, text: ' COMMENTED ' };
  grid.segments(
    x,
    y,
    [
      { bold: true, fg: Palette.title, text: `#${card.pullRequest} ` },
      { bg: verdict.bg, bold: true, fg: Palette.ink, text: verdict.text },
      {
        fg: Palette.muted,
        text: `  ${card.reviewer}${card.reviewerKind === 'agent' ? ' (agent)' : ''}`,
      },
    ],
    w,
  );
  y += 1;
  for (const thread of card.threads) {
    if (y > last) {
      return;
    }
    const outcome =
      thread.outcome === null
        ? { fg: Palette.faint, text: '… answering' }
        : OutcomeStyle[thread.outcome]!;
    const sev =
      thread.severity === 'high'
        ? Palette.red
        : thread.severity === 'low'
          ? Palette.faint
          : Palette.amber;
    grid.segments(
      x,
      y,
      [
        { fg: Palette.accent, text: `${thread.file.split('/').pop()}:${thread.line} ` },
        { bold: true, fg: sev, text: `${thread.severity} ` },
        { fg: Palette.text, strike: thread.outcome === 'fixed', text: thread.body },
      ],
      w - width(outcome.text) - 1,
    );
    grid.segments(x + w - width(outcome.text), y, [outcome], width(outcome.text));
    y += 1;
    if (y <= last && rect.h >= 10 && thread.excerpt.length > 0) {
      grid.put(x + 2, y, fit(`│ ${thread.excerpt[0]!.trim()}`, w - 2), {
        bg: Palette.panel,
        fg: Palette.faint,
      });
      y += 1;
    }
    if (y <= last && thread.outcome !== null && thread.reply !== '' && rect.h >= 8) {
      grid.put(
        x + 2,
        y,
        fit(`↳ ${thread.reply}${thread.sha === null ? '' : ` (${thread.sha.slice(0, 7)})`}`, w - 2),
        { fg: Palette.muted },
      );
      y += 1;
    }
  }
};

const ToneColor: Record<string, string> = {
  bad: Palette.red,
  good: Palette.green,
  info: Palette.text,
  warn: Palette.amber,
};

const drawLogLines = (grid: Grid, ctx: FrameContext, rect: Rect): void => {
  const lines = ctx.state.activity.logLines.slice(-rect.h).reverse();
  lines.forEach((line, index) => {
    grid.segments(
      rect.x,
      rect.y + index,
      [
        { fg: Palette.faint, text: `${shortClock(line.log)} ` },
        { fg: Palette.muted, text: `${line.kind.padEnd(6)} ` },
        ...(line.pullRequest === null
          ? []
          : [{ fg: Palette.title, text: `#${line.pullRequest} ` }]),
        { fg: ToneColor[line.tone] ?? Palette.text, text: line.text },
      ],
      rect.w,
    );
  });
};

const drawDeveloper = (grid: Grid, ctx: FrameContext, rect: Rect, tab: number): void => {
  const developer = ctx.state.developers[tab - 1];
  if (developer === undefined) {
    return;
  }
  const color = developerColor(ctx.state, developer.login);
  const mine = ctx.state.agents.filter(
    agent => agent.developer === developer.login && agent.launchedDisplay <= ctx.display,
  );
  const working = mine.filter(agent => agent.finished === null);
  grid.segments(
    rect.x,
    rect.y,
    [
      { bold: true, fg: color, text: developerName(ctx.state, developer.login) },
      {
        fg: Palette.muted,
        text: `  ${working.length} working · ${mine.length - working.length} done · ${developer.prompts} prompt${developer.prompts === 1 ? '' : 's'}`,
      },
    ],
    rect.w,
  );
  working.slice(0, rect.h - 1).forEach((agent, index) => {
    grid.segments(
      rect.x,
      rect.y + 1 + index,
      [
        { bold: true, fg: color, text: `${KindGlyph[agent.kind]} ` },
        { fg: Palette.title, text: `${agentLabel(agent).slice(2)} ` },
        { fg: Palette.muted, text: `${agent.type} in ${nodeOf(agent)}` },
        ...(agent.progress === null
          ? []
          : [{ fg: Palette.text, text: `  ${agent.progress.state}` }]),
      ],
      rect.w,
    );
  });
};

/**
 * Each pull request's latest CI attempt, in the order the pull requests first ran.
 */
const ciPulls = (runs: CiRunRow[]): CiRunRow[] => {
  const latest = new Map<number, CiRunRow>();
  for (const run of runs) {
    const seen = latest.get(run.pullRequest);
    if (seen === undefined || run.attempt >= seen.attempt) {
      latest.set(run.pullRequest, run);
    }
  }
  return [...latest.values()];
};

const chosenRun = (ctx: FrameContext, tab: number): CiRunRow | undefined =>
  tab === 0 ? undefined : ciPulls(ctx.state.activity.ciRuns)[tab - 1];

/**
 * Draws one panel's body into its rect, then its frame over the edges so the bodies that frame themselves share one look.
 */
const drawPanel = (grid: Grid, ctx: FrameContext, id: PanelId, rect: Rect): TabSpan[] => {
  const tabs = panelTabs(id, ctx);
  const tab = tabIndex(id, ctx);
  const body = inner(rect);
  const selected = selectedAgent(ctx);
  switch (id) {
    case 'ci': {
      const { number, run } = ciFocus(ctx.state.activity.ciRuns, chosenRun(ctx, tab));
      drawCiRun(grid, ctx, rect, number, run);
      break;
    }
    case 'code': {
      const latest = [...writers(ctx)].sort((a, b) => lastWrite(ctx, b) - lastWrite(ctx, a))[0];
      const agent =
        tab === 0
          ? (selected !== undefined && lastWrite(ctx, selected) > 0) || ctx.selected !== null
            ? selected
            : latest
          : writers(ctx)[tab - 1];
      drawCodePipeline(grid, ctx, body, agent);
      break;
    }
    case 'flow':
      drawSkillFlow(
        grid,
        ctx,
        { h: rect.h - 2, w: rect.w - 2, x: rect.x + 1, y: rect.y + 1 },
        selected?.id ?? null,
      );
      break;
    case 'inspector':
      drawInspector(grid, ctx, body, selected);
      break;
    case 'pulls':
      drawPulls(grid, ctx, body, tab);
      break;
    case 'reviews':
      drawReviews(grid, ctx, body, tab);
      break;
    case 'story':
      drawStory(grid, ctx, body);
      break;
    case 'system':
      if (tab === 1) {
        drawLogLines(grid, ctx, body);
      } else {
        drawSystem(grid, ctx, rect);
      }
      break;
    case 'team':
      if (tab === 0) {
        drawTeam(grid, ctx, rect);
      } else {
        drawDeveloper(grid, ctx, body, tab);
      }
      break;
  }
  return drawFrame(grid, ctx, id, rect, tabs, tab);
};

/**
 * Where the last frame put each panel and its tabs, for the mouse.
 */
export interface DeskMap {
  panels: { id: PanelId; rect: Rect; tabs: TabSpan[] }[];
}

/**
 * Renders the desk: the header, the counters, every panel in its place (or the focused one filling the screen), the caption and the footer.
 */
export const drawDesk = (grid: Grid, ctx: FrameContext): DeskMap => {
  const { cols, rows } = ctx;
  const map: DeskMap = { panels: [] };
  const open = isOpen(ctx.desk);
  const focus = shownPanel(ctx.desk);
  // The pull requests' overview opens as the board, and CI as its run view.
  if (open && focus === 'pulls' && tabIndex('pulls', ctx) === 0) {
    drawBoard(grid, ctx);
    return map;
  }
  if (open && focus === 'ci') {
    drawCi(grid, ctx, chosenRun(ctx, tabIndex('ci', ctx)));
    return map;
  }
  drawHeader(grid, ctx);
  if (tall(rows)) {
    drawProgress(grid, ctx, 1);
  }
  drawCounters(grid, ctx, tall(rows) ? 2 : 1, false);
  const layout = deskLayout(cols, rows);
  if (open) {
    const rect = { h: layout.bottom - layout.top, w: cols, x: 0, y: layout.top };
    map.panels.push({ id: focus, rect, tabs: drawPanel(grid, ctx, focus, rect) });
  } else {
    for (const id of PanelIds) {
      const rect = layout.rects[id];
      if (rect !== undefined) {
        map.panels.push({ id, rect, tabs: drawPanel(grid, ctx, id, rect) });
      }
    }
  }
  drawCaption(grid, ctx, rows - 2, 1);
  drawFooter(grid, ctx);
  return map;
};
