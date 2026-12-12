import type { FrameContext } from './context.ts';
import type { Grid, Segment } from './grid.ts';

import { labelSegments } from './chrome.ts';
import { bigText, bigWidth, drawConfetti, drawGradientLines } from './effects.ts';
import { fit, width } from './grid.ts';
import { guardStops } from './panels.ts';
import { clock, Palette, tokens } from './theme.ts';

interface Card {
  caption: string;
  color: string;
  detail: string;
  value: string;
}

const cards = (ctx: FrameContext): Card[] => {
  const { state } = ctx;
  const prs = Object.values(state.pullRequests);
  const merged = prs.filter(row => row.merged).length;
  const closed = Object.values(state.issues).filter(issue => issue.state === 'closed').length;
  const leftOpen = prs.filter(row => row.leftOpen).length;
  const reviews = state.reviews.approve + state.reviews.changes + state.reviews.comment;
  const findings = state.findings.high + state.findings.medium + state.findings.low;
  return [
    {
      caption: 'pull requests merged',
      color: Palette.green,
      detail: `of ${prs.length} in motion`,
      value: String(merged),
    },
    {
      caption: 'issues closed',
      color: Palette.green,
      detail: `${leftOpen} left open on purpose`,
      value: String(closed),
    },
    {
      caption: 'reviews posted',
      color: Palette.agent,
      detail: `${state.reviews.approve} approve · ${state.reviews.changes} changes`,
      value: String(reviews),
    },
    {
      caption: 'findings raised',
      color: Palette.amber,
      detail: `${state.findings.high} high · ${state.findings.medium} med · ${state.findings.low} low`,
      value: String(findings),
    },
    {
      caption: 'commits pushed',
      color: Palette.you,
      detail: `${state.threads.fixed} fixed · ${state.threads.declined} declined`,
      value: String(state.pushes),
    },
    {
      caption: 'conflicts + CI fixed',
      color: Palette.green,
      detail: `${state.conflictsResolved} conflict · ${state.ciFixed} red CI`,
      value: String(state.conflictsResolved + state.ciFixed),
    },
    {
      caption: 'guardrail stops',
      color: Palette.red,
      detail: 'unsafe steps blocked',
      value: String(guardStops(ctx)),
    },
    {
      caption: 'agents launched',
      color: Palette.agent,
      detail: `peak ${state.peakAgents} · ${tokens(state.metricsSeen ? state.metrics.tokens.to : state.tokens)} tokens`,
      value: String(state.agentsLaunched),
    },
    {
      caption: 'wall time of the run',
      color: Palette.title,
      detail: `shown at x${Math.round(ctx.factor)}`,
      value: clock(ctx.runDuration).replace(/^00:/, ''),
    },
    {
      caption: state.humanInputs === 1 ? 'sentence typed' : 'sentences typed',
      color: Palette.you,
      detail: state.humanInputs === 1 ? 'then hands off' : 'one each, then hands off',
      value: String(state.humanInputs),
    },
  ];
};

const centered = (grid: Grid, ctx: FrameContext, y: number, parts: Segment[]): void => {
  const total = parts.reduce((sum, part) => sum + width(part.text), 0);
  grid.segments(Math.max(1, Math.floor((ctx.cols - total) / 2)), y, parts, ctx.cols - 2);
};

export const drawSummary = (grid: Grid, ctx: FrameContext): void => {
  const since = ctx.display - (ctx.state.summaryDisplay ?? ctx.display);
  const banner = bigText(ctx.cols >= 100 ? 'SHIPPED' : 'DONE', ctx.cols >= 80 ? 'block' : 'tiny');
  const bannerW = bigWidth(banner);
  const list = cards(ctx);
  const perRow = ctx.cols >= 140 ? 5 : ctx.cols >= 100 ? 4 : 2;
  const cardRows = Math.ceil(list.length / perRow);
  const tall = ctx.rows >= 36 + (cardRows - 2) * 10;
  const cardH = tall ? 10 : 6;
  const contentH = banner.length + 3 + cardRows * (cardH + 1) + 1;
  const top = Math.max(0, Math.floor((ctx.rows - 1 - contentH) / 2));

  const reveal = Math.min(1, since / 0.5);
  drawGradientLines(
    grid,
    banner.slice(0, Math.ceil(banner.length * reveal)),
    Math.floor((ctx.cols - bannerW) / 2),
    top,
    ctx.display * 0.35,
  );

  let y = top + banner.length + 1;
  const product = ctx.state.run?.product ?? '';
  centered(grid, ctx, y, [
    ...labelSegments(ctx),
    {
      fg: Palette.text,
      text: `  ${product} · ${ctx.state.developers.length > 2 ? `${ctx.state.developers.length} developers, each with a fleet of agents` : 'one prompt, a fleet of agents'} · ${clock(ctx.runDuration)} of work in ${Math.round(ctx.displayDuration)} seconds`,
    },
  ]);
  y += 2;

  const cardW = Math.floor((ctx.cols - 4) / perRow);
  const inner = cardW - 6;
  list.forEach((card, index) => {
    const x = 2 + (index % perRow) * cardW;
    const cy = y + Math.floor(index / perRow) * (cardH + 1);
    if (since - 0.35 - index * 0.08 < 0) {
      return;
    }
    grid.box(x, cy, cardW - 2, cardH, { fg: Palette.border });
    const numberRows = cardH - 4;
    const block = tall ? bigText(card.value, 'block') : [];
    const big = tall && bigWidth(block) <= inner ? block : bigText(card.value, 'tiny');
    if (bigWidth(big) <= inner && big.length <= numberRows) {
      const offset = Math.floor((numberRows - big.length) / 2);
      big.forEach((line, row) =>
        grid.put(x + 2, cy + 1 + offset + row, line, { bold: true, fg: card.color }),
      );
    } else {
      grid.put(x + 2, cy + 1, fit(card.value, inner), { bold: true, fg: card.color });
    }
    grid.put(x + 2, cy + cardH - 3, fit(card.caption, inner), { bold: true, fg: Palette.title });
    grid.put(x + 2, cy + cardH - 2, fit(card.detail, inner), { fg: Palette.muted });
  });
  y += cardRows * (cardH + 1);

  const notes: Segment[] = [{ bold: true, fg: Palette.amber, text: 'Left open on purpose:  ' }];
  Object.values(ctx.state.pullRequests)
    .filter(row => row.leftOpen)
    .forEach(row =>
      notes.push({
        fg: Palette.text,
        text: `#${row.number} ${row.title} (design disagreement)   `,
      }),
    );
  Object.values(ctx.state.issues)
    .filter(issue => issue.state === 'open' && issue.pullRequest === null)
    .forEach(issue =>
      notes.push({
        fg: Palette.text,
        text: `issue #${issue.number} ${issue.title} (${issue.labels.join(', ')})   `,
      }),
    );
  if (y < ctx.rows - 1) {
    centered(grid, ctx, y, notes);
  }

  const area = { h: ctx.rows - 1, w: ctx.cols, x: 0, y: 0 };
  drawConfetti(grid, area, Math.floor(ctx.cols / 2), top + 3, 991, since, 90);
  drawConfetti(grid, area, Math.floor(ctx.cols / 4), top + 3, 523, since - 0.2, 50);
  drawConfetti(grid, area, Math.floor((ctx.cols * 3) / 4), top + 3, 777, since - 0.35, 50);
};
