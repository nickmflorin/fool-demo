import type { FrameContext } from './context.ts';
import type { Grid, Segment } from './grid.ts';
import type { AgentRow, BoardState } from '../state.ts';

import { mix, Palette } from './theme.ts';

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

/**
 * The run's progress on one row: issues done of issues ready, and pull requests merged of pull requests opened.
 */
export const drawProgress = (grid: Grid, ctx: FrameContext, y: number): void => {
  const { cols, state } = ctx;
  const progress = runProgress(state);
  const wide = cols >= 140;
  const barW = wide ? 18 : 14;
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
  grid.segments(0, y, left, cols);
};
