import type {
  Activity,
  CiRunRow,
  CiRunState,
  ReviewCard,
  TabActivity,
  ThreadOutcome,
} from '../activity.ts';
import type { Stage, StageStatus } from '../events.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment, Style } from './grid.ts';
import type { Lane, PullRequestRow } from '../state.ts';
import type { DeskLevel, FrameContext, PanelId } from './context.ts';
import type { TreeNode } from '../tree.ts';
import type { Writer } from './writers.ts';

import { latestRuns } from '../activity.ts';
import { lookup } from '../lookup.ts';
import { isQuiet, isSettled } from '../outcome.ts';
import { laneOf } from '../state.ts';
import { plainTitle, plural } from '../words.ts';

import { drawBoard } from './board.ts';
import { drawFooter, drawHeader, segmentsWidth } from './chrome.ts';
import { ciFocus, drawCi, drawCiRun } from './ci.ts';
import { drawCodePipeline, drawCodeTotals, pipelineHeight } from './codepipe.ts';
import { isOpen, PanelIds, PanelNames, shownPanel } from './context.ts';
import { drawFlowchart } from './flowchart.ts';
import { fit, width, wrap } from './grid.ts';
import { drawGuardLegend, drawGuardrails } from './guardrails.ts';
import { kindLegend } from './marks.ts';
import { drawOutcome } from './outcome.ts';
import { drawRulesCount, drawRulesInPlay } from './rules-in-play.ts';
import { drawRules } from './rules.ts';
import { drawSkillFlow } from './skillflow.ts';
import { drawFlowStory, drawStory } from './story.ts';
import { developerColor, developerName, Palette, SeverityColor, span } from './theme.ts';
import {
  cursorNode,
  drawNodeDetail,
  drawTree,
  followedIn,
  spinner,
  treeDeveloper,
  treeTab,
  treeTabs,
} from './tree.ts';
import { writersOf } from './writers.ts';

export interface Tab {
  bad?: boolean;
  label: string;
}

/**
 * Defines where every panel sits, and the region the desk fills. Below 140 columns the developers
 * panel gives way.
 */
export interface DeskLayout {
  bottom: number;
  hidden: PanelId[];
  rects: Partial<Record<PanelId, Rect>>;
  top: number;
}

/**
 * Defines the smallest screen that fits the skill flow and the flowchart beside everything else.
 */
const ChartColumns = 190;
const ChartRows = 54;

/**
 * Defines what decides the room the lower panels get.
 */
interface DeskHolds {
  /**
   * Whether the run is summed up, which takes the place of the rules it has no more use for.
   */
  isOver: boolean;
  pulls: boolean;
  reviews: boolean;
}

/**
 * Tells whether a terminal has room for the guardrails, the rules in play and the skill flow.
 */
const isFullSize = ({ cols, rows }: Pick<FrameContext, 'cols' | 'rows'>): boolean =>
  cols >= ChartColumns && rows >= ChartRows;

/**
 * Lays the desk out for a full-screen terminal: the skill flow across the top, the guardrails at
 * work under it, the rules in play below them, and the story, the pull requests and the reviews
 * beside the rules. With no pull request yet their panel keeps one line, and with no review yet the
 * reviews have no panel: the story takes the room.
 * A smaller terminal keeps the tree, the story and the pull requests over the rules, the code
 * checks and the reviews. With no review yet the rules take the room. CI, the tree and the
 * flowchart open full screen.
 */
export const deskLayout = (
  cols: number,
  rows: number,
  holds: DeskHolds = { isOver: false, pulls: true, reviews: true },
): DeskLayout => {
  const top = 1;
  const bottom = rows - 1;
  if (!isFullSize({ cols, rows })) {
    return smallLayout(cols, rows, holds);
  }
  const flowH = 11;
  const guardH = Math.round((bottom - top - flowH) * 0.55);
  const y = top + flowH + guardH;
  const h = bottom - y;
  const rulesW = Math.round(cols * 0.65);
  const side = { w: cols - rulesW, x: rulesW };
  const pullsH = holds.pulls ? Math.round(h * 0.3) : 3;
  const reviewsH = holds.reviews ? Math.round(h * 0.26) : 0;
  // A finished run's story counts up what everyone did, so the reviews move under the summary.
  const storyH = h - pullsH - (holds.isOver ? 0 : reviewsH);
  return {
    bottom,
    hidden: ['ci', 'tree', holds.isOver ? 'rules' : 'chart'],
    rects: {
      code: { h: guardH, w: cols, x: 0, y: top + flowH },
      flow: { h: flowH, w: cols, x: 0, y: top },
      ...(holds.isOver
        ? {
            chart: { h: h - reviewsH, w: rulesW, x: 0, y },
            ...(holds.reviews
              ? { reviews: { h: reviewsH, w: rulesW, x: 0, y: y + h - reviewsH } }
              : {}),
          }
        : {
            ...(holds.reviews ? { reviews: { ...side, h: reviewsH, y: y + h - reviewsH } } : {}),
            rules: { h, w: rulesW, x: 0, y },
          }),
      pulls: { ...side, h: pullsH, y: y + storyH },
      story: { ...side, h: storyH, y },
    },
    top,
  };
};

const smallLayout = (cols: number, rows: number, { reviews }: DeskHolds): DeskLayout => {
  const top = 1;
  const bottom = rows - 1;
  const h = bottom - top;
  const bandH = Math.max(8, Math.min(16, Math.round(h * 0.26)));
  const upperH = h - bandH;
  const treeW = Math.round(cols * 0.54);
  const rightW = cols - treeW;
  const storyH = Math.max(10, Math.round(upperH * 0.66));
  const codeW = Math.round(cols * 0.33);
  const rulesW = reviews ? Math.round(cols * 0.3) : cols - codeW;
  return {
    bottom,
    hidden: ['ci', 'flow', 'chart'],
    rects: {
      code: { h: bandH, w: codeW, x: rulesW, y: top + upperH },
      pulls: { h: upperH - storyH, w: rightW, x: treeW, y: top + storyH },
      ...(reviews
        ? {
            reviews: { h: bandH, w: cols - rulesW - codeW, x: rulesW + codeW, y: top + upperH },
          }
        : {}),
      rules: { h: bandH, w: rulesW, x: 0, y: top + upperH },
      story: { h: storyH, w: rightW, x: treeW, y: top },
      tree: { h: upperH, w: treeW, x: 0, y: top },
    },
    top,
  };
};

/**
 * The panels this size shows, in focus order.
 */
export const shownPanels = (cols: number, rows: number): PanelId[] => {
  const { hidden } = deskLayout(cols, rows);
  return PanelIds.filter(id => !hidden.includes(id));
};

/**
 * Returns the labels with a repeat numbered, so two writers on one pull request read "label" and
 * "label · 2".
 */
const distinctLabels = (labels: readonly string[]): string[] =>
  labels.map((label, index) => {
    const seen = labels.slice(0, index).filter(other => other === label).length;
    return seen === 0 ? label : `${label} · ${seen + 1}`;
  });

/**
 * Returns when a writer last wrote or had a finding on its writes, or 0.
 */
const lastWrite = (ctx: FrameContext, writer: Writer): number => {
  const dossier = lookup(ctx.state.activity.dossiers, writer.id);
  if (dossier === undefined) {
    return 0;
  }
  const findings = dossier.findings
    .map(id => lookup(ctx.state.activity.findings, id))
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
    case 'chart':
    case 'flow':
    case 'rules':
    case 'story':
      return [];
    case 'ci':
      return ciPulls(activity).map(run => ({
        bad: run.state === 'failed',
        label: `#${run.pullRequest}`,
      }));
    case 'code':
      // With room for the guardrails, every change is on the one page.
      return isFullSize(ctx)
        ? []
        : [
            { label: 'latest' },
            ...distinctLabels(writersOf(ctx.state).map(writer => writer.tab)).map(label => ({
              label,
            })),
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
          label:
            `#${card.pullRequest}${round > 1 ? ` r${round}` : ''}` +
            ` ${VerdictGlyph[card.verdict]}`,
        };
      });
    case 'tree':
      return treeTabs(ctx);
  }
};

const wantedTab = (id: PanelId, ctx: FrameContext): number => {
  switch (id) {
    case 'chart':
    case 'code':
    case 'flow':
    case 'pulls':
    case 'rules':
    case 'story':
      return ctx.desk.tabs[id] ?? 0;
    case 'ci':
      return ctx.desk.tabs[id] ?? shownRun(ctx);
    case 'reviews':
      return ctx.desk.tabs[id] ?? shownReview(ctx);
    case 'tree':
      return treeTab(ctx);
  }
};

export const tabIndex = (id: PanelId, ctx: FrameContext): number => {
  const count = panelTabs(id, ctx).length;
  /* The tree's lit tab is the developer it draws, picked or followed, so the tab and the tree never
     disagree. */
  return count === 0 ? 0 : Math.max(0, Math.min(count - 1, wantedTab(id, ctx)));
};

/**
 * Defines the seconds a review just posted holds the reader before it goes back to the newest
 * review with comments.
 */
const PostHoldSeconds = 6;

/**
 * Returns the review the reader shows until the presenter picks one: one just posted, else the
 * newest with comments to read that is still the last word on an open pull request, else the
 * newest.
 */
const shownReview = (ctx: FrameContext): number => {
  const cards = ctx.state.activity.reviewCards;
  const newest = cards.length - 1;
  const latest = cards.at(newest);
  if (latest === undefined || ctx.display - latest.postedDisplay < PostHoldSeconds) {
    return newest;
  }
  const withComments = cards.findLastIndex(
    (card, index) =>
      card.threads.length > 0 &&
      lookup(ctx.state.pullRequests, card.pullRequest)?.merged !== true &&
      !cards.slice(index + 1).some(later => later.pullRequest === card.pullRequest),
  );
  return withComments < 0 ? newest : withComments;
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
  // A finished run has no news: what its panels hold now stays as it is.
  if (news === undefined || ctx.state.finished) {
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
 * Finds the tab of the row picked in the open panel, or null where no row is.
 */
const pickedTab = (ctx: FrameContext, tabs: readonly Tab[]): null | number => {
  switch (ctx.desk.level) {
    case 'detail':
    case 'grid':
      return null;
    case 'panel':
      switch (ctx.desk.focus) {
        case 'chart':
        case 'flow':
        case 'rules':
        case 'story':
        case 'tree':
          return null;
        case 'ci':
        case 'reviews':
          return Math.min(ctx.desk.item, tabs.length - 1);
        case 'code':
        case 'pulls':
          // Their first tab is the overview, which is no row.
          return tabs.length < 2 ? null : Math.min(ctx.desk.item + 1, tabs.length - 1);
      }
  }
};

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
            text: ' !',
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
  const widthAt = (index: number): number => widths.at(index) ?? 0;
  let used = widthAt(active);
  // A panel too narrow for the open tab's name shows none, since its first line says the same.
  if (used > room) {
    return spans;
  }
  let widened = true;
  while (widened) {
    const left = from > 0 && used + widthAt(from - 1) + 2 <= room;
    if (left) {
      from -= 1;
      used += widthAt(from);
    }
    const right = to < tabs.length - 1 && used + widthAt(to + 1) + 2 <= room;
    if (right) {
      to += 1;
      used += widthAt(to);
    }
    widened = left || right;
  }
  if (from > 0) {
    cursor = grid.put(cursor, y, '‹', { fg: Palette.muted });
  }
  const picked = focused ? pickedTab(ctx, tabs) : null;
  for (const [offset, tab] of tabs.slice(from, to + 1).entries()) {
    const index = from + offset;
    const open = index === active;
    const style: Style = open
      ? { bg: focused ? Palette.title : Palette.muted, bold: true, fg: Palette.ink }
      : { bg: Palette.panel, fg: tab.bad === true ? Palette.red : Palette.muted };
    spans.push({ index, w: widthAt(index), x: cursor });
    grid.hit(
      cursor,
      y,
      widthAt(index),
      1,
      { index, kind: 'tab', panel: id },
      `show ${tab.label.trim()}`,
    );
    // The row → would open carries the footer's own mark.
    const isPicked = index === picked;
    cursor = grid.segments(cursor, y, [
      {
        ...style,
        ...(isPicked ? { bold: true, fg: open ? style.fg : Palette.accent } : {}),
        text: `${isPicked ? '▸' : ' '}${tab.label} `,
      },
    ]);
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

const LaneName: Record<Lane, { color: string; text: string }> = {
  changes: { color: Palette.amber, text: 'changes' },
  ci: { color: Palette.violet, text: 'CI' },
  draft: { color: Palette.muted, text: 'draft' },
  merged: { color: Palette.green, text: 'merged' },
  ready: { color: Palette.green, text: 'ready' },
  review: { color: Palette.accent, text: 'review' },
};

const ChecksGlyph: Record<PullRequestRow['checks'], Segment> = {
  failing: { fg: Palette.red, text: '✗ checks' },
  none: { fg: Palette.faint, text: '· checks' },
  passing: { fg: Palette.green, text: '✓ checks' },
  pending: { fg: Palette.amber, text: '◌ checks' },
};

/**
 * Defines the stages a pull request's track shows, in order, with the word each one reads as.
 */
const TrackStages: readonly { stage: Stage; text: string }[] = [
  { stage: 'review', text: 'review' },
  { stage: 'address', text: 'fixes' },
  { stage: 'ci', text: 'CI' },
  { stage: 'rebase', text: 'rebase' },
  { stage: 'land', text: 'merge' },
];

/**
 * Defines how far a pull request's CI is, from its checks alone.
 */
const ChecksStatus = {
  failing: 'failed',
  none: undefined,
  passing: 'done',
  pending: 'active',
} as const satisfies Record<PullRequestRow['checks'], StageStatus | undefined>;

const stageStatus = (row: PullRequestRow, stage: Stage): StageStatus | undefined => {
  switch (stage) {
    case 'address':
    case 'open':
    case 'rebase':
    case 'review':
      return row.stages[stage]?.status;
    case 'ci':
      // A run that started before any of the demo's own stages still says how it went.
      return row.stages.ci?.status ?? ChecksStatus[row.checks];
    case 'land':
      return row.merged ? 'done' : row.stages[stage]?.status;
  }
};

const stageMark = (ctx: FrameContext, row: PullRequestRow, stage: Stage): Segment => {
  switch (stageStatus(row, stage)) {
    case 'active':
      return { bold: true, fg: Palette.amber, text: spinner(ctx.display) };
    case 'done':
    case 'fixed':
      return { fg: Palette.green, text: '✓' };
    case 'failed':
      return { bold: true, fg: Palette.red, text: '✗' };
    case 'skipped':
      return { fg: Palette.faint, text: '–' };
    case undefined:
      // A merged pull request reaches no later stage, so one it never had was not needed.
      return { fg: Palette.faint, text: row.merged ? '–' : '·' };
  }
};

/**
 * Defines the column each stage starts in, its mark under its name, and the columns they all take.
 */
const StageStarts = TrackStages.map((_entry, index) =>
  TrackStages.slice(0, index).reduce((sum, { text }) => sum + text.length + 1, 0),
);
const StagesWidth = TrackStages.reduce((sum, { text }) => sum + text.length + 1, 0);

/**
 * Draws the head of the list's stage columns, with what its marks mean.
 */
const drawStageHead = (grid: Grid, ctx: FrameContext, rect: Rect): void => {
  const x = rect.x + rect.w - StagesWidth;
  grid.segments(
    rect.x,
    rect.y,
    [
      { fg: Palette.muted, text: '· next  ' },
      { bold: true, fg: Palette.amber, text: spinner(ctx.display) },
      { fg: Palette.muted, text: ' now  – not needed' },
    ],
    x - rect.x - 1,
  );
  TrackStages.forEach(({ text }, index) => {
    grid.put(x + (StageStarts[index] ?? 0), rect.y, text, { fg: Palette.muted });
  });
};

/**
 * Builds a pull request's stages as one track, for the panel's tab of one pull request.
 */
const stageTrack = (ctx: FrameContext, row: PullRequestRow): Segment[] =>
  TrackStages.flatMap(({ stage, text }, index): Segment[] => {
    const mark = stageMark(ctx, row, stage);
    return [
      ...(index === 0 ? [] : [{ fg: Palette.faint, text: ' ─ ' }]),
      mark,
      {
        fg: mark.fg === Palette.faint ? Palette.faint : Palette.text,
        text: mark.text === '–' ? ` no ${text}` : ` ${text}`,
      },
    ];
  });

/**
 * Defines how each state of a CI run reads.
 */
const CiRunLook = {
  cancelled: { color: Palette.faint, mark: '–', text: 'cancelled' },
  failed: { color: Palette.red, mark: '✗', text: 'failed' },
  passed: { color: Palette.green, mark: '✓', text: 'passed' },
  started: { color: Palette.amber, mark: '▶', text: 'running' },
} as const satisfies Record<CiRunState, { color: string; mark: string; text: string }>;

/**
 * Lists test runs, newest first, as many as the rows hold.
 */
const drawCiRuns = (grid: Grid, ctx: FrameContext, rect: Rect, all: readonly CiRunRow[]): void => {
  const runs = [...all].sort((a, b) => b.startedLog - a.startedLog);
  if (runs.length === 0 || rect.h < 3) {
    return;
  }
  grid.put(rect.x, rect.y, fit('TEST RUNS, NEWEST FIRST', rect.w), {
    bold: true,
    fg: Palette.title,
  });
  runs.slice(0, rect.h - 1).forEach((run, index) => {
    const look = CiRunLook[run.state];
    grid.segments(
      rect.x,
      rect.y + 1 + index,
      [
        { bold: true, fg: look.color, text: `${look.mark} ` },
        { bold: true, fg: Palette.title, text: `#${run.pullRequest} `.padEnd(5) },
        { fg: look.color, text: look.text.padEnd(10) },
        {
          fg: Palette.muted,
          text: span((run.endedLog ?? ctx.runClock) - run.startedLog).padEnd(7),
        },
        { fg: Palette.muted, text: plural(run.jobs.length, 'job') },
      ],
      rect.w,
    );
  });
};

/**
 * Renders the pull requests: each with the stages it has been through, or one of them whole, with
 * its reviews under it where the panel is opened.
 */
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
    drawStageHead(grid, ctx, rect);
    y += 1;
    const room = rect.h - 1;
    const shown = order.length > room ? order.slice(0, room - 1) : order;
    const titleW = Math.max(1, w - StagesWidth - 9);
    const titles = new Map(shown.map(row => [row.number, wrap(plainTitle(row.title), titleW)]));
    // Titles wrap while the rows hold them all, and are cut to a row each once they do not.
    const wraps = [...titles.values()].reduce((sum, lines) => sum + lines.length, 0) <= room;
    for (const row of shown) {
      const lines = wraps ? (titles.get(row.number) ?? []) : [fit(plainTitle(row.title), titleW)];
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
          {
            fg: row.merged ? Palette.muted : Palette.text,
            text: lines.at(0) ?? '',
          },
        ],
        w,
      );
      TrackStages.forEach(({ stage }, index) => {
        grid.segments(x + w - StagesWidth + (StageStarts[index] ?? 0), y, [
          stageMark(ctx, row, stage),
        ]);
      });
      lines.slice(1).forEach((text, index) => {
        grid.put(x + 7, y + 1 + index, text, { fg: row.merged ? Palette.muted : Palette.text });
      });
      y += Math.max(1, lines.length);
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
    drawCiRuns(grid, ctx, { h: last - y, w, x, y: y + 1 }, ctx.state.activity.ciRuns);
    return;
  }
  const row = rows.at(tab - 1);
  if (row === undefined) {
    return;
  }
  const lane = LaneName[laneOf(row)];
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
      ChecksGlyph[row.checks],
      { fg: Palette.muted, text: `  review ${row.review.replace('-', ' ')}` },
    ],
    [
      { fg: Palette.muted, text: `commit ${row.head}, into ${row.base}` },
      ...(row.queuePosition === null
        ? []
        : [{ fg: Palette.green, text: `  merge train ${row.queuePosition}` }]),
    ],
    [
      {
        fg: row.unresolvedThreads > 0 ? Palette.amber : Palette.muted,
        text: plural(row.unresolvedThreads, 'open thread'),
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
  if (!isOpen(ctx.desk)) {
    return;
  }
  // Opened, what happened to it and its test runs go on under the facts, its reviews beside them.
  const listW = Math.floor(w * 0.42);
  y += 1;
  const told = drawFlowStory(grid, ctx, { h: last - y + 1, w: listW, x, y }, row.number);
  y += told === 0 ? 0 : told + 1;
  drawCiRuns(
    grid,
    ctx,
    { h: last - y + 1, w: listW, x, y },
    ctx.state.activity.ciRuns.filter(run => run.pullRequest === row.number),
  );
  const cards = ctx.state.activity.reviewCards.filter(card => card.pullRequest === row.number);
  const beside: Rect = { h: rect.h - 2, w: w - listW - 4, x: x + listW + 4, y: rect.y + 2 };
  if (cards.length === 0) {
    grid.put(beside.x, beside.y, fit('No review yet', beside.w), { fg: Palette.muted });
  }
  let reviewY = beside.y;
  for (const card of cards.reverse()) {
    if (reviewY + 2 > last) {
      break;
    }
    reviewY = drawReview(grid, ctx, { ...beside, h: last - reviewY + 1, y: reviewY }, card) + 1;
  }
};

const OutcomeStyle: Record<ThreadOutcome, Segment> = {
  declined: { bold: true, fg: Palette.violet, text: '↶ declined' },
  fixed: { bold: true, fg: Palette.green, text: '✓ fixed' },
  open: { bold: true, fg: Palette.amber, text: '◌ left open' },
};

const VerdictStyle: Record<ReviewCard['verdict'], { color: string; text: string }> = {
  APPROVE: { color: Palette.green, text: 'APPROVED' },
  COMMENT: { color: Palette.accent, text: 'COMMENTED' },
  REQUEST_CHANGES: { color: Palette.red, text: 'CHANGES REQUESTED' },
};

/**
 * Defines how many lines a review's summary may take on the card before it is cut.
 */
const SummaryLines = 4;

/**
 * Wraps a text onto at most a number of rows. One that needs more ends in … after a whole word, so
 * a cut never reads as the end of what was written.
 */
const wrapTo = (text: string, w: number, rows: number): string[] => {
  const lines = wrap(text, w);
  if (lines.length <= rows || rows < 1) {
    return lines.slice(0, Math.max(0, rows));
  }
  const last = lines.at(rows - 1) ?? '';
  const ending = width(last) + 2 <= w ? last : last.slice(0, Math.max(0, last.lastIndexOf(' ')));
  return [...lines.slice(0, rows - 1), `${ending.replace(/[,;:]$/, '')} …`];
};

/**
 * The review's body: what it says on GitHub, or, for an older log, what its comments add up to.
 */
const reviewSummary = (card: ReviewCard): string => {
  if (card.summary !== null) {
    return card.summary;
  }
  if (card.threads.length === 0) {
    switch (card.verdict) {
      case 'APPROVE':
        return 'No findings: approved as it stands.';
      case 'COMMENT':
      case 'REQUEST_CHANGES':
        return 'No inline comments.';
    }
  }
  const counts = ['high', 'medium', 'low']
    .map(
      severity =>
        [severity, card.threads.filter(thread => thread.severity === severity).length] as const,
    )
    .filter(([, count]) => count > 0)
    .map(([severity, count]) => `${count} ${severity}`);
  const answered = card.threads.filter(thread => thread.outcome !== null).length;
  return `${plural(card.threads.length, 'comment')} (${counts.join(', ')})${
    answered > 0 ? `, ${answered} answered` : ''
  }.`;
};

const ReviewerSuffix = { agent: "'s agent", teammate: '' } as const;

/**
 * Tells whether an agent is answering a pull request's comments now.
 */
const isAnswering = (ctx: FrameContext, pullRequest: number): boolean => {
  switch (lookup(ctx.state.pullRequests, pullRequest)?.stages.address?.status) {
    case 'active':
      return !ctx.state.finished;
    case 'done':
    case 'failed':
    case 'fixed':
    case 'skipped':
    case undefined:
      return false;
  }
};

/**
 * Defines the rows below which a review shows its comments alone, without counting them or quoting
 * code.
 */
const ShortReview = 7;

/**
 * Draws one review as GitHub shows it, its verdict, its body and each comment with the code it is
 * on and how it was answered, and returns the row under it.
 */
const drawReview = (grid: Grid, ctx: FrameContext, rect: Rect, card: ReviewCard): number => {
  const { w, x } = rect;
  let y = rect.y;
  const last = rect.y + rect.h - 1;
  const verdict = VerdictStyle[card.verdict];
  const who = `${developerName(ctx.state, card.reviewer)}${ReviewerSuffix[card.reviewerKind]}`;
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
  /* The summary shows whole up to a few lines, leaving room for the threads.
     A count of the comments takes a row from what they say, so a few rows leave it out. */
  const isShort = rect.h < ShortReview && card.summary === null && card.threads.length > 0;
  const summary = isShort
    ? []
    : wrapTo(reviewSummary(card), w, Math.min(SummaryLines, last - y + 1));
  for (const text of summary) {
    grid.put(x, y, text, { fg: Palette.text });
    y += 1;
  }
  for (const thread of card.threads) {
    if (y + 1 > last) {
      break;
    }
    y += isShort ? 0 : 1;
    const sev = SeverityColor[thread.severity] ?? Palette.amber;
    const outcome =
      thread.outcome === null
        ? { fg: Palette.faint, text: isAnswering(ctx, card.pullRequest) ? '… answering' : 'open' }
        : OutcomeStyle[thread.outcome];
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
    // In a few rows the comment matters more than the code it is on.
    for (const code of thread.excerpt.slice(0, rect.h >= 12 ? 3 : rect.h >= ShortReview ? 1 : 0)) {
      if (y > last) {
        return y;
      }
      // Code is cut where the panel ends, since a cut at a word can leave a line nothing at all.
      const line = `│ ${code}`;
      grid.put(x + 2, y, width(line) > w - 2 ? `${line.slice(0, w - 3).trimEnd()}…` : line, {
        fg: Palette.faint,
      });
      y += 1;
    }
    for (const text of wrapTo(thread.body, w - 2, Math.min(2, last - y + 1))) {
      grid.put(x + 2, y, text, { fg: Palette.text, strike: thread.outcome === 'fixed' });
      y += 1;
    }
    if (y <= last && thread.outcome !== null && thread.reply !== '') {
      const sha = thread.sha === null ? '' : ` (${thread.sha.slice(0, 7)})`;
      grid.put(x + 2, y, fit(`└ ${thread.reply}${sha}`, w - 2), { fg: Palette.muted });
      y += 1;
    }
  }
  return y;
};

/**
 * Renders the review reader: one review whole, then the earlier ones, whole too where the panel is
 * opened and a line each in the grid.
 */
const drawReviews = (grid: Grid, ctx: FrameContext, rect: Rect, tab: number): void => {
  const cards = ctx.state.activity.reviewCards;
  const card = cards.at(tab);
  const last = rect.y + rect.h - 1;
  if (card === undefined) {
    grid.put(rect.x, rect.y, fit('No review yet', rect.w), { fg: Palette.muted });
    return;
  }
  let y = drawReview(grid, ctx, rect, card);
  // The rows left list the other reviews, newest first, so the panel never sits half empty.
  const others = cards.filter(other => other !== card).reverse();
  if (others.length > 0 && y + 2 <= last) {
    y += 1;
    grid.put(rect.x, y, fit('EARLIER', rect.w), { bold: true, fg: Palette.title });
    y += 1;
    if (isOpen(ctx.desk)) {
      for (const other of others) {
        if (y > last) {
          break;
        }
        y = drawReview(grid, ctx, { ...rect, h: last - y + 1, y }, other) + 1;
      }
      return;
    }
    for (const other of others) {
      if (y > last) {
        break;
      }
      const style = VerdictStyle[other.verdict];
      const reviewer = developerName(ctx.state, other.reviewer);
      const room = rect.w - 6 - style.text.length - width(reviewer) - 5;
      // A few words of a review say nothing, so a narrow panel names only who gave it.
      grid.segments(
        rect.x,
        y,
        [
          { fg: Palette.title, text: `#${other.pullRequest}  ` },
          { fg: style.color, text: style.text.toLowerCase() },
          {
            fg: Palette.muted,
            text: `  ${reviewer}${room < 24 ? '' : ` · ${reviewSummary(other)}`}`,
          },
        ],
        rect.w,
      );
      y += 1;
    }
  }
};

/**
 * Lists the latest CI run of each pull request, in the order of their numbers.
 */
const ciPulls = (activity: Activity): CiRunRow[] =>
  [...latestRuns(activity).values()].sort((a, b) => a.pullRequest - b.pullRequest);

/**
 * Finds the tab CI opens on: a run under way, else the one that changed last.
 */
const shownRun = ({ state: { activity } }: FrameContext): number => {
  const { number } = ciFocus(activity.ciRuns, undefined);
  return ciPulls(activity).findIndex(run => run.pullRequest === number);
};

const chosenRun = (ctx: FrameContext, tab: number): CiRunRow | undefined =>
  ciPulls(ctx.state.activity).at(tab);

/**
 * Finds the node the flowchart is about: the tree's cursor once the presenter moves it, else the
 * agent the tree follows.
 */
const chartFocus = (ctx: FrameContext): TreeNode | undefined => {
  if (!ctx.desk.tree.follow) {
    return cursorNode(ctx, treeBodyHeight(ctx.cols, ctx.rows));
  }
  const { tree } = ctx.state;
  return (
    followedIn(ctx) ??
    tree.nodes[
      tree.roots[treeDeveloper(ctx.state, treeTab(ctx)) ?? tree.developers.at(0)?.login ?? ''] ?? ''
    ]
  );
};

/**
 * Draws the pull requests opened over the screen: the board, and under it every pull request with
 * the stages it has been through and its test runs, beside the latest reviews.
 */
const drawPullsOverview = (grid: Grid, ctx: FrameContext, rect: Rect): void => {
  if (pullRows(ctx).length === 0) {
    drawPulls(grid, ctx, rect, 0);
    return;
  }
  const listW = Math.floor(rect.w * 0.42);
  // The board gives way to the lists, which hold what its cards say in full.
  const board = drawBoard(grid, ctx, { ...rect, h: Math.floor(rect.h / 2) });
  const below = { h: rect.h - board - 1, y: rect.y + board + 1 };
  drawPulls(grid, ctx, { ...below, w: listW, x: rect.x }, 0);
  drawReviews(
    grid,
    ctx,
    { ...below, w: rect.w - listW - 4, x: rect.x + listW + 4 },
    tabIndex('reviews', ctx),
  );
};

/**
 * Tells whether the flowchart sums up the whole run, which it does with nothing left to follow
 * until a tree row is picked. A question still open means the run goes on once answered.
 */
const isSummedUp = (ctx: FrameContext): boolean =>
  ctx.desk.tree.follow && (ctx.asked ?? []).length === 0 && isQuiet(ctx.state, ctx.runClock);

/**
 * Draws one panel's body into its rect, then its frame over the edges so the bodies that frame
 * themselves share one look.
 */
const drawPanel = (grid: Grid, ctx: FrameContext, id: PanelId, rect: Rect): TabSpan[] => {
  const tabs = panelTabs(id, ctx);
  const tab = tabIndex(id, ctx);
  const body = inner(rect);
  switch (id) {
    case 'chart':
      if (isSummedUp(ctx)) {
        drawOutcome(grid, ctx, body);
      } else {
        drawFlowchart(grid, ctx, body, chartFocus(ctx));
      }
      break;
    case 'ci': {
      const { number, run } = ciFocus(ctx.state.activity.ciRuns, chosenRun(ctx, tab));
      drawCiRun(grid, ctx, rect, number, run);
      break;
    }
    case 'code': {
      if (isFullSize(ctx)) {
        drawGuardrails(grid, ctx, body);
        drawFrame(grid, ctx, id, rect, [], 0);
        drawGuardLegend(grid, ctx, {
          w: rect.w - PanelNames.code.title.length - 7,
          x: rect.x + PanelNames.code.title.length + 4,
          y: rect.y,
        });
        return [];
      }
      const recent = writersOf(ctx.state).sort((a, b) => lastWrite(ctx, b) - lastWrite(ctx, a));
      const picked =
        tab === 0 ? (pickedWriter(ctx) ?? recent.at(0)) : writersOf(ctx.state).at(tab - 1);
      if (tab === 0 && ctx.desk.tree.follow && !isOpen(ctx.desk) && isSettled(ctx.state)) {
        drawCodeTotals(grid, ctx, body);
        break;
      }
      drawCodePipeline(grid, ctx, body, picked);
      // Opened, the latest one has the others under it, as many as the screen holds whole.
      if (picked !== undefined && tab === 0 && isOpen(ctx.desk)) {
        let y = body.y + pipelineHeight(ctx, picked) + 1;
        for (const writer of recent.filter(other => other.id !== picked.id)) {
          const h = pipelineHeight(ctx, writer);
          if (y + h > body.y + body.h) {
            break;
          }
          drawCodePipeline(grid, ctx, { ...body, h, y }, writer);
          y += h + 1;
        }
      }
      break;
    }
    case 'flow': {
      drawSkillFlow(grid, ctx, body);
      drawFrame(grid, ctx, id, rect, [], 0);
      const legend: Segment[] = [{ text: ' ' }, ...kindLegend(), { text: ' ' }];
      grid.segments(rect.x + rect.w - segmentsWidth(legend) - 3, rect.y, legend);
      return [];
    }
    case 'pulls':
      if (tab === 0 && isOpen(ctx.desk)) {
        drawPullsOverview(grid, ctx, body);
      } else {
        drawPulls(grid, ctx, body, tab);
      }
      break;
    case 'reviews':
      drawReviews(grid, ctx, body, tab);
      break;
    case 'rules':
      if (!isFullSize(ctx)) {
        drawRules(grid, ctx, body);
        break;
      }
      drawRulesInPlay(grid, ctx, body);
      drawFrame(grid, ctx, id, rect, [], 0);
      drawRulesCount(grid, ctx, { x: rect.x + PanelNames.rules.title.length + 4, y: rect.y });
      return [];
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
  (deskLayout(cols, rows).rects.tree?.h ?? rows - 2) - 2;

/**
 * Returns who is picked in the work tree, when the presenter has picked one that writes code.
 */
const pickedWriter = (ctx: FrameContext): undefined | Writer => {
  if (ctx.desk.tree.follow) {
    return undefined;
  }
  const node = cursorNode(ctx, treeBodyHeight(ctx.cols, ctx.rows));
  return node === undefined ? undefined : writersOf(ctx.state).find(({ id }) => id === node.id);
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
 * Returns the pull request the panel in focus is about: the one its tab shows, the review's, or the
 * one the tree's cursor is working on.
 */
const focusedPullRequest = (ctx: FrameContext): null | number => {
  switch (ctx.desk.focus) {
    case 'chart':
    case 'ci':
    case 'code':
    case 'flow':
    case 'rules':
    case 'story':
      return null;
    case 'pulls': {
      const tab = tabIndex('pulls', ctx);
      return tab === 0 ? null : (pullRows(ctx)[tab - 1]?.number ?? null);
    }
    case 'reviews':
      return ctx.state.activity.reviewCards[tabIndex('reviews', ctx)]?.pullRequest ?? null;
    case 'tree': {
      let node = cursorNode(ctx, treeBodyHeight(ctx.cols, ctx.rows));
      while (node !== undefined) {
        const named = /(?:→ |reviews |pull request )#(\d+)/.exec(
          `${node.label ?? ''} ${node.name}`,
        );
        if (named !== null) {
          return Number(named[1]);
        }
        node = node.parent === null ? undefined : ctx.state.tree.nodes[node.parent];
      }
      return null;
    }
  }
};

/**
 * Defines at which levels the keys pick inside one panel rather than between the panels.
 */
const IsPicking = {
  detail: true,
  grid: false,
  panel: true,
} as const satisfies Record<DeskLevel, boolean>;

/**
 * Renders the desk: the header, every panel in its place (or the open one filling the screen), and
 * the footer. The work tree stays in its place while its rows are picked, and fills the screen with
 * a node's detail.
 */
export const drawDesk = (grid: Grid, ctx: FrameContext): DeskMap => {
  const { cols, rows } = ctx;
  grid.pullRequest = ctx.halt?.pr ?? focusedPullRequest(ctx);
  const map: DeskMap = { gap: { w: 0, x: 0 }, panels: [] };
  const focus = shownPanel(ctx.desk);
  const layout = deskLayout(cols, rows, {
    isOver: isSummedUp(ctx),
    pulls: pullRows(ctx).length > 0,
    reviews: ctx.state.activity.reviewCards.length > 0,
  });
  // A panel picked from stays in the grid only where the grid has it.
  const open = isOpen(ctx.desk) || (IsPicking[ctx.desk.level] && layout.rects[focus] === undefined);
  // CI opens as its run view.
  if (open && focus === 'ci') {
    map.gap = drawCi(grid, ctx, chosenRun(ctx, tabIndex('ci', ctx)));
    return map;
  }
  map.gap = drawHeader(grid, ctx);
  if (open) {
    const rect = { h: layout.bottom - layout.top, w: cols, x: 0, y: layout.top };
    map.panels.push({ id: focus, rect, tabs: drawPanel(grid, ctx, focus, rect) });
  } else {
    grid.picked = layout.rects[focus] ?? null;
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
