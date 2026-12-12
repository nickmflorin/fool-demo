import type { FrameContext } from './context.ts';
import type { Grid, Segment } from './grid.ts';
import type { AgentRow, BoardState, Sample } from '../state.ts';

import { tweenAt } from '../state.ts';

import { segmentsWidth } from './chrome.ts';
import { mix, Palette, Spark, tokens } from './theme.ts';

export interface RunProgress {
  issuesDone: number;
  issuesReady: number;
  merged: number;
  opened: number;
}

export const runProgress = (state: BoardState): RunProgress => {
  const issues = Object.values(state.issues).filter(issue => issue.labels.includes('ready'));
  const prs = Object.values(state.pullRequests);
  return {
    issuesDone: issues.filter(issue => issue.state === 'closed').length,
    issuesReady: issues.length,
    merged: prs.filter(row => row.merged).length,
    opened: prs.length,
  };
};

export type NowKind = 'checks' | 'reviewing' | 'rules' | 'writing';

/**
 * What a working agent is doing at this moment, in the four words the "right now" count uses.
 */
export const nowKindOf = (agent: AgentRow): NowKind => {
  const state = agent.progress?.state ?? '';
  if (agent.gate !== null || state === 'reading rules') {
    return 'rules';
  }
  if (/waiting|testing|watching|checking/.test(state)) {
    return 'checks';
  }
  if (agent.kind === 'reviewer') {
    return 'reviewing';
  }
  return 'writing';
};

export const nowCounts = (state: BoardState): Record<NowKind, number> => {
  const counts: Record<NowKind, number> = { checks: 0, reviewing: 0, rules: 0, writing: 0 };
  for (const agent of state.agents) {
    if (agent.finished === null) {
      counts[nowKindOf(agent)] += 1;
    }
  }
  return counts;
};

export const NowStyle: Record<
  NowKind,
  { color: string; glyph: string; short: string; word: string }
> = {
  checks: { color: Palette.teal, glyph: '⧗', short: 'on checks', word: 'on checks' },
  reviewing: { color: Palette.violet, glyph: '◆', short: 'reviewing', word: 'reviewing' },
  rules: { color: Palette.amber, glyph: '▣', short: 'on rules', word: 'reading rules' },
  writing: { color: Palette.you, glyph: '✎', short: 'writing', word: 'writing' },
};

/**
 * The "right now" count as segments: a glyph, a number and a word per activity, faint where nobody is doing it.
 */
export const nowSegments = (state: BoardState, short: boolean, busyOnly = false): Segment[] => {
  const counts = nowCounts(state);
  return (Object.keys(NowStyle) as NowKind[])
    .filter(kind => !busyOnly || counts[kind] > 0)
    .flatMap(kind => {
      const style = NowStyle[kind];
      const count = counts[kind];
      const color = count > 0 ? style.color : Palette.faint;
      return [
        { bold: true, fg: color, text: style.glyph },
        { bold: true, fg: count > 0 ? Palette.white : Palette.faint, text: String(count) },
        {
          fg: count > 0 ? Palette.muted : Palette.faint,
          text: ` ${short ? style.short : style.word}  `,
        },
      ];
    });
};

/**
 * A bar of `size` cells, filled in eighths, so a bar of 20 cells moves 160 times across its length.
 */
export const bar = (fraction: number, size: number, color: string, glow = 0): Segment[] => {
  const k = Math.min(1, Math.max(0, fraction));
  const eighths = Math.round(k * size * 8);
  const full = Math.floor(eighths / 8);
  const part = eighths % 8;
  const partial = part === 0 ? '' : ['', '▏', '▎', '▍', '▌', '▋', '▊', '▉'][part]!;
  const empty = Math.max(0, size - full - (partial === '' ? 0 : 1));
  return [
    { bg: Palette.track, fg: mix(color, Palette.white, glow * 0.6), text: '█'.repeat(full) },
    { bg: Palette.track, fg: color, text: partial },
    { bg: Palette.track, text: ' '.repeat(empty) },
  ];
};

const valueAt = (samples: readonly Sample[], log: number, name: 'rulesRead' | 'tokens'): number => {
  let low = 0;
  let high = samples.length - 1;
  let found = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (samples[middle]!.log <= log) {
      found = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return found < 0 ? 0 : samples[found]![name];
};

/**
 * The span the sparklines spread over: the whole run when it is known, otherwise the next round span with room to grow.
 */
const SpanSteps = [60, 120, 300, 600, 900, 1800, 3600, 7200, 14400, 28800, 86400];

const sparkSpan = (ctx: FrameContext): number =>
  ctx.runDuration >= ctx.runClock && ctx.runDuration > 0
    ? ctx.runDuration
    : (SpanSteps.find(step => step >= ctx.runClock * 1.2) ??
      Math.ceil(ctx.runClock / 86400) * 86400);

/**
 * How fast a count grew, one cell per slice of the run: the burn, not the total. Cells not yet reached stay blank.
 */
export const sparkline = (
  ctx: FrameContext,
  name: 'rulesRead' | 'tokens',
  cells: number,
): string => {
  const span = sparkSpan(ctx);
  const rates: (null | number)[] = [];
  for (let index = 0; index < cells; index += 1) {
    const start = (index / cells) * span;
    const end = ((index + 1) / cells) * span;
    if (start > ctx.runClock) {
      rates.push(null);
      continue;
    }
    const to = Math.min(end, ctx.runClock);
    rates.push(
      Math.max(0, valueAt(ctx.state.samples, to, name) - valueAt(ctx.state.samples, start, name)) /
        ((to - start) / (end - start) || 1),
    );
  }
  const peak = Math.max(1, ...rates.map(rate => rate ?? 0));
  return rates
    .map(rate =>
      rate === null
        ? ' '
        : rate <= 0
          ? '▁'
          : Spark[
              Math.min(
                Spark.length - 1,
                Math.max(0, Math.round((rate / peak) * (Spark.length - 1))),
              )
            ]!,
    )
    .join('');
};

/**
 * The run's progress on one row: issues done of issues ready, pull requests merged of pull requests opened, and how
 * fast tokens and rules are being spent. Narrower terminals drop the sparklines first.
 */
export const drawProgress = (grid: Grid, ctx: FrameContext, y: number): void => {
  const { cols, state } = ctx;
  const progress = runProgress(state);
  const wide = cols >= 140;
  const barW = wide ? 18 : 14;
  const sparkW = wide ? 14 : 8;
  const mergeGlow =
    state.lastMergeDisplay === null
      ? 0
      : Math.max(0, 1 - (ctx.display - state.lastMergeDisplay) / 1.2);
  const label = (text: string): Segment => ({ bold: true, fg: Palette.muted, text });
  const count = (done: number, of: number, noun = ''): Segment[] => [
    { bold: true, fg: Palette.white, text: ` ${done}` },
    { fg: Palette.muted, text: ` of ${of}${noun}` },
  ];
  const left: Segment[] = [
    { text: '  ' },
    label('ISSUES DONE '),
    ...bar(
      progress.issuesReady === 0 ? 0 : progress.issuesDone / progress.issuesReady,
      barW,
      Palette.you,
    ),
    ...count(progress.issuesDone, progress.issuesReady),
    { text: '    ' },
    label('MERGED '),
    ...bar(
      progress.opened === 0 ? 0 : progress.merged / progress.opened,
      barW,
      Palette.green,
      mergeGlow,
    ),
    // The total grows as the run opens pull requests, so it says what it counts.
    ...count(progress.merged, progress.opened, ' opened'),
  ];
  const sparks: Segment[] = [
    label(wide ? 'TOKEN BURN ' : 'TOKENS '),
    { fg: Palette.violet, text: sparkline(ctx, 'tokens', sparkW) },
    {
      bold: true,
      fg: Palette.text,
      text: ` ${tokens(Math.round(tweenAt(state.metrics.tokens, ctx.display)))}`,
    },
    { text: '   ' },
    label(wide ? 'RULES READ ' : 'RULES '),
    { fg: Palette.amber, text: sparkline(ctx, 'rulesRead', sparkW) },
    {
      bold: true,
      fg: Palette.text,
      text: ` ${Math.round(tweenAt(state.metrics.rulesRead, ctx.display))}`,
    },
    { text: '  ' },
  ];
  grid.segments(0, y, left, cols);
  const sparksW = segmentsWidth(sparks);
  if (segmentsWidth(left) + sparksW + 2 <= cols) {
    grid.segments(cols - sparksW, y, sparks, sparksW);
  }
};
