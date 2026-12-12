import type { CiRunRow, ReviewCard, TabActivity } from '../activity.ts';
import type { Stage } from '../events.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment, Style } from './grid.ts';
import type { AgentRow, PullRequestRow } from '../state.ts';
import type { FrameContext, PanelId } from './context.ts';

import { laneOf } from '../state.ts';

import { drawBoard } from './board.ts';
import { drawFooter, drawHeader } from './chrome.ts';
import { ciFocus, drawCi, drawCiRun } from './ci.ts';
import { drawCodePipeline } from './codepipe.ts';
import { isOpen, PanelIds, PanelNames, shownPanel } from './context.ts';
import { fit, width, wrap } from './grid.ts';
import { agentLabel } from './inspector.ts';
import { drawRules } from './rules.ts';
import { drawStory } from './story.ts';
import { developerColor, developerName, KindVerb, Palette } from './theme.ts';
import { cursorNode, drawNodeDetail, drawTree, spinner, treeTabs } from './tree.ts';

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

/**
 * Lays the desk out for a full-screen terminal: the work tree on the left over most of the height, the story and the
 * pull requests beside it, and the rules, code checks and reviews in a band along the bottom. CI has no place in the
 * grid and opens full screen.
 */
export const deskLayout = (cols: number, rows: number): DeskLayout => {
  const top = 1;
  const bottom = rows - 1;
  const h = bottom - top;
  const bandH = Math.max(8, Math.min(16, Math.round(h * 0.26)));
  const upperH = h - bandH;
  const treeW = Math.round(cols * 0.54);
  const rightW = cols - treeW;
  const storyH = Math.max(10, Math.round(upperH * 0.66));
  const rulesW = Math.round(cols * 0.3);
  const codeW = Math.round(cols * 0.33);
  const rects: Partial<Record<PanelId, Rect>> = {
    code: { h: bandH, w: codeW, x: rulesW, y: top + upperH },
    pulls: { h: upperH - storyH, w: rightW, x: treeW, y: top + storyH },
    reviews: { h: bandH, w: cols - rulesW - codeW, x: rulesW + codeW, y: top + upperH },
    rules: { h: bandH, w: rulesW, x: 0, y: top + upperH },
    story: { h: storyH, w: rightW, x: treeW, y: top },
    tree: { h: upperH, w: treeW, x: 0, y: top },
  };
  return { bottom, hidden: ['ci'], rects, top };
};

/**
 * The panels this size shows, in focus order.
 */
export const shownPanels = (cols: number, rows: number): PanelId[] => {
  const { hidden } = deskLayout(cols, rows);
  return PanelIds.filter(id => !hidden.includes(id));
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
  COMMENT: '✎',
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
        { label: 'latest' },
        ...distinctLabels(writers(ctx).map(
            // The work it is on, then what it does there, so two agents on one pull request read apart.
            agent => `${agentLabel(agent, ctx.state.pullRequests).slice(2)} ${KindVerb[agent.kind]}`,
          )).map(label => ({ label })),
      ];
    case 'pulls':
      return [
        { label: 'All' },
        ...pullRows(ctx).map(row => ({ bad: row.checks === 'failing', label: `#${row.number}` })),
      ];
    case 'reviews':
      // A pull request reviewed again gets its round, so its two tabs are told apart.
      return activity.reviewCards.map((card, index) => {
        const round = activity.reviewCards
          .slice(0, index + 1)
          .filter(other => other.pullRequest === card.pullRequest).length;
        return {
          bad: card.verdict === 'REQUEST_CHANGES',
          label: `#${card.pullRequest}${round > 1 ? ` r${round}` : ''} ${VerdictGlyph[card.verdict]}`,
        };
      });
    case 'tree':
      return treeTabs(ctx);
    default:
      return [];
  }
};

export const tabIndex = (id: PanelId, ctx: FrameContext): number => {
  const count = panelTabs(id, ctx).length;
  const wanted = ctx.desk.tabs[id] ?? (id === 'reviews' ? shownReview(ctx) : 0);
  return count === 0 ? 0 : Math.max(0, Math.min(count - 1, wanted));
};

/**
 * Seconds a review just posted holds the reader before it goes back to the newest review with comments.
 */
const PostHoldSeconds = 6;

/**
 * The review the reader shows until the presenter picks one: one just posted, else the newest with comments to read.
 */
const shownReview = (ctx: FrameContext): number => {
  const cards = ctx.state.activity.reviewCards;
  const newest = cards.length - 1;
  if (newest < 0 || ctx.display - cards[newest]!.postedDisplay < PostHoldSeconds) {
    return newest;
  }
  for (let index = newest; index >= 0; index -= 1) {
    if (cards[index]!.threads.length > 0) {
      return index;
    }
  }
  return newest;
};

const ActivityOf: Partial<Record<PanelId, TabActivity>> = {
  ci: 'ci',
  code: 'code',
  pulls: 'prs',
  reviews: 'reviews',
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

/**
 * Defines the stages a pull request's track shows, in order, with the word each one reads as.
 */
const TrackStages: readonly { stage: Stage; text: string }[] = [
  { stage: 'open', text: 'opened' },
  { stage: 'review', text: 'review' },
  { stage: 'address', text: 'fixes' },
  { stage: 'ci', text: 'CI' },
  { stage: 'rebase', text: 'rebase' },
  { stage: 'land', text: 'merge' },
];

/**
 * A pull request's stages as one track: each stage it reached marked done, failed or under way, the rest dim.
 */
const stageTrack = (ctx: FrameContext, row: PullRequestRow): Segment[] => {
  const parts: Segment[] = [];
  TrackStages.forEach(({ stage, text }, index) => {
    const cell = row.stages[stage];
    const merged = stage === 'land' && row.merged;
    const status = merged ? 'done' : cell?.status;
    const mark: Segment =
      status === 'done' || status === 'fixed'
        ? { fg: Palette.green, text: '✓' }
        : status === 'failed'
          ? { bold: true, fg: Palette.red, text: '✗' }
          : status === 'active'
            ? { bold: true, fg: Palette.amber, text: spinner(ctx.display) }
            : status === 'skipped' && stage !== 'rebase'
              ? { fg: Palette.faint, text: '–' }
              : { fg: Palette.faint, text: '·' };
    if (index > 0) {
      parts.push({ fg: Palette.faint, text: ' ─ ' });
    }
    parts.push(mark, {
      fg: status === undefined || status === 'skipped' ? Palette.faint : Palette.text,
      text: status === 'skipped' && stage !== 'rebase' ? ` no ${text}` : ` ${text}`,
    });
  });
  return parts;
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
    // Open pull requests first, newest at the top, then the merged ones.
    const order = [...rows].sort(
      (a, b) => Number(a.merged) - Number(b.merged) || b.number - a.number,
    );
    const shown = order.length > rect.h ? order.slice(0, rect.h - 1) : order;
    for (const row of shown) {
      const track = stageTrack(ctx, row);
      const trackW = track.reduce((sum, part) => sum + width(part.text), 0);
      const titleW = Math.max(8, w - trackW - 10);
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
          { bold: true, fg: developerColor(ctx.state, row.author), text: '■ ' },
          {
            bold: true,
            fg: row.merged ? Palette.muted : Palette.title,
            text: `#${row.number} `.padEnd(5),
          },
          { fg: row.merged ? Palette.muted : Palette.text, text: fit(row.title, titleW) },
        ],
        w,
      );
      if (trackW + titleW + 8 <= w) {
        grid.segments(x + w - trackW, y, track, trackW);
      }
      y += 1;
    }
    if (shown.length < order.length) {
      const merged = order.slice(shown.length).filter(row => row.merged).length;
      grid.put(
        x,
        y,
        fit(`… ${order.length - shown.length} more${merged > 0 ? `, ${merged} merged` : ''}`, w),
        {
          fg: Palette.faint,
        },
      );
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
    stageTrack(ctx, row),
    [
      { bold: true, fg: lane.color, text: lane.text },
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
        { bold: true, fg: Palette.amber, text: `${spinner(ctx.display)} ` },
        { fg: Palette.text, text: `${agent.type} ` },
        { fg: Palette.muted, text: agent.model },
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

const VerdictStyle: Record<ReviewCard['verdict'], { color: string; text: string }> = {
  APPROVE: { color: Palette.green, text: 'APPROVED' },
  COMMENT: { color: Palette.accent, text: 'COMMENTED' },
  REQUEST_CHANGES: { color: Palette.red, text: 'CHANGES REQUESTED' },
};

const SeverityColor: Record<string, string> = { high: Palette.red, low: Palette.faint, medium: Palette.amber };

/**
 * Defines how many lines a review's summary may take on the card before it is cut.
 */
const SummaryLines = 4;

/**
 * A line that fits the width, ending in … where it had to lose words.
 */
const cutEnd = (text: string, w: number): string =>
  text.length <= w ? text : `${text.slice(0, Math.max(0, w - 2)).trimEnd()} …`;

/**
 * The review's body: what it says on GitHub, or, for an older log, what its comments add up to.
 */
const reviewSummary = (card: ReviewCard): string => {
  if (card.summary !== null) {
    return card.summary;
  }
  if (card.threads.length === 0) {
    return card.verdict === 'APPROVE' ? 'No findings: approved as it stands.' : 'No inline comments.';
  }
  const counts = ['high', 'medium', 'low']
    .map(severity => [severity, card.threads.filter(thread => thread.severity === severity).length] as const)
    .filter(([, count]) => count > 0)
    .map(([severity, count]) => `${count} ${severity}`);
  const answered = card.threads.filter(thread => thread.outcome !== null).length;
  return `${card.threads.length} comment${card.threads.length === 1 ? '' : 's'} (${counts.join(', ')})${
    answered > 0 ? `, ${answered} answered` : ''
  }.`;
};

/**
 * Renders the review reader: one review as GitHub shows it, its verdict, its body and each comment with the code it is
 * on and how it was answered, then the earlier reviews a line each.
 */
const drawReviews = (grid: Grid, ctx: FrameContext, rect: Rect, tab: number): void => {
  const cards = ctx.state.activity.reviewCards;
  const card = cards[tab];
  const { w, x } = rect;
  let y = rect.y;
  const last = rect.y + rect.h - 1;
  if (card === undefined) {
    grid.put(x, y, fit('No review has been posted yet.', w), { fg: Palette.muted });
    return;
  }
  const verdict = VerdictStyle[card.verdict];
  const who = `${developerName(ctx.state, card.reviewer)}${card.reviewerKind === 'agent' ? "'s agent" : ''}`;
  grid.segments(
    x,
    y,
    [
      { bold: true, fg: Palette.title, text: `#${card.pullRequest}  ` },
      { bold: true, fg: verdict.color, text: verdict.text },
      { fg: Palette.muted, text: `  ${who}` },
    ],
    w,
  );
  y += 1;
  // The summary shows whole up to a few lines, leaving room for the threads; a longer one ends its last line with …,
  // so a cut never reads as the end of what the reviewer wrote.
  const summary = wrap(reviewSummary(card), w);
  const shown = summary.slice(0, SummaryLines);
  if (summary.length > SummaryLines) {
    shown[SummaryLines - 1] = cutEnd(`${shown[SummaryLines - 1]!} …`, w);
  }
  for (const [index, text] of shown.entries()) {
    if (y > last) {
      return;
    }
    grid.put(x, y, y === last && index < shown.length - 1 ? cutEnd(`${text} …`, w) : text, { fg: Palette.text });
    y += 1;
  }
  for (const thread of card.threads) {
    if (y + 1 > last) {
      break;
    }
    y += 1;
    const sev = SeverityColor[thread.severity] ?? Palette.amber;
    const outcome = thread.outcome === null
        ? { fg: Palette.faint, text: ctx.state.finished ? 'unanswered' : '… answering' } : OutcomeStyle[thread.outcome]!;
    const place = thread.file === '' ? '' : `${thread.file}:${thread.line}`;
    grid.segments(
      x,
      y,
      [
        { bold: true, fg: sev, text: `● ${thread.severity.padEnd(6)} ` },
        { fg: Palette.accent, text: place },
      ],
      w - width(outcome.text) - 1,
    );
    grid.segments(x + w - width(outcome.text), y, [outcome], width(outcome.text));
    y += 1;
    for (const code of thread.excerpt.slice(0, rect.h >= 12 ? 3 : 1)) {
      if (y > last) {
        return;
      }
      grid.put(x + 2, y, fit(`│ ${code}`, w - 2), { fg: Palette.faint });
      y += 1;
    }
    for (const text of wrap(thread.body, w - 2).slice(0, 2)) {
      if (y > last) {
        return;
      }
      grid.put(x + 2, y, text, { fg: Palette.text, strike: thread.outcome === 'fixed' });
      y += 1;
    }
    if (y <= last && thread.outcome !== null && thread.reply !== '') {
      const sha = thread.sha === null ? '' : ` (${thread.sha.slice(0, 7)})`;
      grid.put(x + 2, y, fit(`└ ${thread.reply}${sha}`, w - 2), { fg: Palette.muted });
      y += 1;
    }
  }
  // The rows left list the other reviews, newest first, so the panel never sits half empty.
  const others = cards.filter(other => other !== card).reverse();
  if (others.length > 0 && y + 2 <= last) {
    y += 1;
    grid.put(x, y, fit('EARLIER', w), { bold: true, fg: Palette.title });
    y += 1;
    for (const other of others) {
      if (y > last) {
        break;
      }
      const style = VerdictStyle[other.verdict];
      grid.segments(
        x,
        y,
        [
          { fg: Palette.title, text: `#${other.pullRequest}  ` },
          { fg: style.color, text: style.text.toLowerCase() },
          { fg: Palette.muted, text: `  ${developerName(ctx.state, other.reviewer)} · ${reviewSummary(other)}` },
        ],
        w,
      );
      y += 1;
    }
  }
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
  switch (id) {
    case 'ci': {
      const { number, run } = ciFocus(ctx.state.activity.ciRuns, chosenRun(ctx, tab));
      drawCiRun(grid, ctx, rect, number, run);
      break;
    }
    case 'code': {
      const latest = [...writers(ctx)].sort((a, b) => lastWrite(ctx, b) - lastWrite(ctx, a))[0];
      drawCodePipeline(
        grid,
        ctx,
        body,
        tab === 0 ? (pickedWriter(ctx) ?? latest) : writers(ctx)[tab - 1],
      );
      break;
    }
    case 'pulls':
      drawPulls(grid, ctx, body, tab);
      break;
    case 'reviews':
      drawReviews(grid, ctx, body, tab);
      break;
    case 'rules':
      drawRules(grid, ctx, body);
      break;
    case 'story':
      drawStory(grid, ctx, body);
      break;
    case 'tree':
      if (ctx.desk.level === 'detail') {
        drawNodeDetail(grid, ctx, body, cursorNode(ctx, treeBodyHeight(ctx.cols, ctx.rows)));
      } else {
        drawTree(
          grid,
          ctx,
          { h: rect.h - 2, w: rect.w - 3, x: rect.x + 1, y: rect.y + 1 },
          ctx.desk.focus === 'tree' && ctx.desk.level === 'panel',
        );
      }
      break;
  }
  return drawFrame(grid, ctx, id, rect, tabs, tab);
};

/**
 * The rows the work tree's lines get in the grid, which the keys need to keep the cursor in view.
 */
export const treeBodyHeight = (cols: number, rows: number): number =>
  (deskLayout(cols, rows).rects.tree?.h ?? 3) - 2;

/**
 * The agent picked in the work tree, when the presenter has picked one that writes code.
 */
const pickedWriter = (ctx: FrameContext): AgentRow | undefined => {
  if (ctx.desk.tree.follow) {
    return undefined;
  }
  const node = cursorNode(ctx, treeBodyHeight(ctx.cols, ctx.rows));
  return node === undefined ? undefined : writers(ctx).find(agent => agent.id === node.id);
};

/**
 * Where the last frame put each panel and its tabs, for the mouse.
 */
export interface DeskMap {
  /**
   * The header's blank span, where a toast shows as one line.
   */
  gap: { w: number; x: number };
  panels: { id: PanelId; rect: Rect; tabs: TabSpan[] }[];
}

/**
 * Renders the desk: the header, every panel in its place (or the open one filling the screen), and the footer. The
 * work tree stays in its place while its rows are picked, and fills the screen with a node's detail.
 */
/**
 * The pull request the panel in focus is about: the one its tab shows, the review's, or the one the tree's cursor is
 * working on.
 */
const focusedPullRequest = (ctx: FrameContext): null | number => {
  switch (ctx.desk.focus) {
    case 'pulls': {
      const tab = tabIndex('pulls', ctx);
      return tab === 0 ? null : (pullRows(ctx)[tab - 1]?.number ?? null);
    }
    case 'reviews':
      return ctx.state.activity.reviewCards[tabIndex('reviews', ctx)]?.pullRequest ?? null;
    case 'tree': {
      let node = cursorNode(ctx, treeBodyHeight(ctx.cols, ctx.rows));
      while (node !== undefined) {
        const named = /(?:→ |reviews |pull request )#(\d+)/.exec(`${node.label ?? ''} ${node.name}`);
        if (named !== null) {
          return Number(named[1]);
        }
        node = node.parent === null ? undefined : ctx.state.tree.nodes[node.parent];
      }
      return null;
    }
    default:
      return null;
  }
};

export const drawDesk = (grid: Grid, ctx: FrameContext): DeskMap => {
  const { cols, rows } = ctx;
  grid.pullRequest = ctx.halt?.pr ?? focusedPullRequest(ctx);
  const map: DeskMap = { gap: { w: 0, x: 0 }, panels: [] };
  const focus = shownPanel(ctx.desk);
  const open = isOpen(ctx.desk) && !(focus === 'tree' && ctx.desk.level === 'panel');
  // The pull requests' overview opens as the board, and CI as its run view.
  if (open && focus === 'pulls' && tabIndex('pulls', ctx) === 0) {
    map.gap = drawBoard(grid, ctx);
    return map;
  }
  if (open && focus === 'ci') {
    map.gap = drawCi(grid, ctx, chosenRun(ctx, tabIndex('ci', ctx)));
    return map;
  }
  map.gap = drawHeader(grid, ctx);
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
  drawFooter(grid, ctx);
  return map;
};
