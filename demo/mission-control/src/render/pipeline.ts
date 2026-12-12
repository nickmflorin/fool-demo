import type { AgentRow, IssueRow, PullRequestRow } from '../state.ts';
import type { FrameContext } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid } from './grid.ts';
import type { Stage } from '../events.ts';

import { Stages } from '../events.ts';

import { clip, fit } from './grid.ts';
import { ActorColor, clock, developerColor, developerName, mix, Palette } from './theme.ts';

export type LaneRow =
  | { agent: AgentRow | null; issue: IssueRow; kind: 'issue' }
  | { kind: 'pr'; row: PullRequestRow };

export const laneRows = (ctx: FrameContext): LaneRow[] => {
  const { state } = ctx;
  const prs = Object.values(state.pullRequests)
    .sort((a, b) => a.number - b.number)
    .map((row): LaneRow => ({ kind: 'pr', row }));
  const issues = Object.values(state.issues)
    .filter(issue => issue.state === 'open' && issue.pullRequest === null)
    .sort((a, b) => a.number - b.number)
    .map(
      (issue): LaneRow => ({
        agent:
          state.agents.find(agent => agent.issue === issue.number && agent.finished === null) ??
          null,
        issue,
        kind: 'issue',
      }),
    );
  return [...prs, ...issues];
};

export interface PipelineLayout {
  byX: number;
  issueX: number;
  laneX: number;
  nowW: number;
  nowX: number;
  prX: number;
  spacing: number;
  titleW: number;
  titleX: number;
}

export const pipelineLayout = (rect: Rect, wide: boolean): PipelineLayout => {
  const prX = rect.x + 1;
  const titleX = prX + 5;
  const titleW = wide ? 28 : 20;
  const byX = titleX + titleW + 1;
  const issueX = byX + 10;
  const laneX = issueX + 6;
  const spacing = wide ? 8 : 7;
  const nowX = laneX + 5 * spacing + 6;
  return {
    byX,
    issueX,
    laneX,
    nowW: rect.x + rect.w - nowX - 1,
    nowX,
    prX,
    spacing,
    titleW,
    titleX,
  };
};

const StageLabels: Record<Stage, string> = {
  address: 'address',
  ci: 'ci',
  land: 'land',
  open: 'open',
  rebase: 'rebase',
  review: 'review',
};

const pulse = (display: number, speed = 3): number => (Math.sin(display * Math.PI * speed) + 1) / 2;

export const stepBar = (progress: number): { empty: string; filled: string } => {
  const filled = Math.max(0, Math.min(4, Math.round(progress)));
  return { empty: '□'.repeat(4 - filled), filled: '■'.repeat(filled) };
};

const drawLane = (
  grid: Grid,
  layout: PipelineLayout,
  y: number,
  row: PullRequestRow,
  display: number,
): void => {
  const { laneX, spacing } = layout;
  const defined = Stages.map(stage => row.stages[stage]);
  Stages.forEach((stage, index) => {
    const x = laneX + index * spacing;
    const cell = defined[index];
    if (index > 0) {
      const lineStart = x - spacing + 1;
      const lineLength = spacing - 1;
      const reachedLater = defined
        .slice(index)
        .some(later => later !== undefined && later.status !== 'skipped');
      if (cell !== undefined && cell.status !== 'skipped') {
        const fraction = Math.min(1, Math.max(0, (display - cell.display) / 0.45));
        const filled = Math.round(fraction * lineLength);
        const color = cell.status === 'failed' ? Palette.red : ActorColor[cell.actor];
        grid.put(lineStart, y, '─'.repeat(filled), { fg: color });
        grid.put(lineStart + filled, y, '┈'.repeat(lineLength - filled), { fg: Palette.faint });
      } else if (reachedLater) {
        grid.put(lineStart, y, '─'.repeat(lineLength), { fg: Palette.faint });
      }
    }
    if (cell === undefined) {
      const laterReached = defined.slice(index + 1).some(later => later !== undefined);
      if (laterReached || (!row.merged && !row.leftOpen)) {
        grid.put(x, y, '·', { fg: Palette.faint });
      }
      return;
    }
    switch (cell.status) {
      case 'active':
        grid.put(x, y, Math.floor(display * 4) % 2 === 0 ? '◐' : '◓', {
          bold: true,
          fg: mix(Palette.amber, '#fff7d6', pulse(display)),
        });
        break;
      case 'done':
        grid.put(x, y, '●', {
          bold: true,
          fg:
            stage === 'land'
              ? Palette.green
              : stage === 'ci'
                ? Palette.green
                : ActorColor[cell.actor],
        });
        break;
      case 'failed':
        grid.put(x, y, '✗', { bold: true, fg: Palette.red });
        break;
      case 'fixed':
        grid.put(x - 2, y, '✗', { bold: true, fg: Palette.red });
        grid.put(x - 1, y, '→', { fg: Palette.muted });
        grid.put(x, y, '●', { bold: true, fg: Palette.green });
        break;
      case 'skipped':
        grid.put(x, y, '·', { fg: Palette.muted });
        break;
    }
  });
};

const drawNow = (grid: Grid, layout: PipelineLayout, y: number, row: PullRequestRow): void => {
  const { nowW, nowX } = layout;
  if (row.merged && row.mergedLog !== null) {
    grid.segments(
      nowX,
      y,
      [
        { bold: true, fg: Palette.green, text: '✓ MERGED ' },
        { fg: Palette.green, text: clock(row.mergedLog) },
        { fg: Palette.muted, text: row.issue === null ? '' : `  closes #${row.issue}` },
      ],
      nowW,
    );
    return;
  }
  if (row.leftOpen) {
    grid.segments(
      nowX,
      y,
      [{ fg: Palette.amber, text: 'changes requested, left open on purpose' }],
      nowW,
    );
    return;
  }
  const badges: { fg: string; text: string }[] = [];
  if (row.isDraft) {
    badges.push({ fg: Palette.faint, text: 'draft ' });
  }
  if (row.checks === 'failing') {
    badges.push({ fg: Palette.red, text: 'CI ✗ ' });
  }
  if ((row.behindBase ?? 0) > 0) {
    badges.push({ fg: Palette.amber, text: `behind ${row.behindBase} ` });
  }
  if (row.activeOp !== null) {
    const bar = stepBar(row.progress);
    grid.segments(
      nowX,
      y,
      [
        ...badges,
        { bold: true, fg: Palette.text, text: `${row.activeOp} ` },
        { fg: Palette.amber, text: bar.filled },
        { fg: Palette.faint, text: bar.empty },
        { fg: Palette.text, text: `  ${row.text}` },
      ],
      nowW,
    );
    return;
  }
  grid.segments(nowX, y, [...badges, { fg: Palette.muted, text: row.text }], nowW);
};

export const drawPipeline = (
  grid: Grid,
  ctx: FrameContext,
  rect: Rect,
  wide: boolean,
): Map<number, number> => {
  const layout = pipelineLayout(rect, wide);
  const header = rect.y;
  const labelStyle = { bold: true, fg: Palette.muted };
  grid.put(layout.prX, header, 'PR', labelStyle);
  grid.put(layout.titleX, header, 'title', labelStyle);
  grid.put(layout.byX, header, 'by', labelStyle);
  grid.put(layout.issueX, header, 'issue', labelStyle);
  Stages.forEach((stage, index) => {
    const x = layout.laneX + index * layout.spacing;
    const label = StageLabels[stage];
    grid.put(
      x,
      header,
      label.length >= layout.spacing ? label.slice(0, layout.spacing - 2) : label,
      labelStyle,
    );
  });
  grid.put(layout.nowX, header, 'now', labelStyle);

  const rowsY = new Map<number, number>();
  const rows = laneRows(ctx).slice(0, rect.h - 1);
  rows.forEach((lane, index) => {
    const y = header + 1 + index;
    if (lane.kind === 'issue') {
      drawIssueRow(
        grid,
        layout,
        y,
        lane,
        ctx.display,
        developerName(ctx.state, lane.issue.author),
        developerColor(ctx.state, lane.issue.author),
      );
      return;
    }
    const { row } = lane;
    rowsY.set(row.number, y);
    const authorColor = developerColor(ctx.state, row.author);
    const muted = row.merged || row.leftOpen;
    grid.put(layout.prX, y, `#${row.number}`, {
      bold: !muted,
      fg: muted ? Palette.muted : Palette.accent,
    });
    grid.put(layout.titleX, y, fit(row.title, layout.titleW), {
      fg: muted ? Palette.muted : Palette.text,
    });
    grid.put(layout.byX, y, clip(developerName(ctx.state, row.author), 9), {
      bold: true,
      fg: authorColor,
    });
    grid.put(layout.issueX, y, row.issue === null ? '--' : `#${row.issue}`, { fg: Palette.muted });
    drawLane(grid, layout, y, row, ctx.display);
    drawNow(grid, layout, y, row);
    drawMergeFlash(grid, rect, y, row, ctx.display);
  });
  drawConflicts(grid, layout, ctx, rowsY);
  return rowsY;
};

const drawIssueRow = (
  grid: Grid,
  layout: PipelineLayout,
  y: number,
  lane: Extract<LaneRow, { kind: 'issue' }>,
  display: number,
  author: string,
  authorColor: string,
): void => {
  const { agent, issue } = lane;
  const notReady = !issue.labels.includes('ready');
  const titleColor = agent === null ? Palette.faint : Palette.text;
  grid.put(layout.prX, y, '--', { fg: Palette.faint });
  grid.put(layout.titleX, y, fit(issue.title, layout.titleW), { fg: titleColor });
  grid.put(layout.byX, y, clip(author, 9), {
    bold: agent !== null,
    fg: agent === null ? Palette.faint : authorColor,
  });
  grid.put(layout.issueX, y, `#${issue.number}`, { fg: Palette.faint });
  if (notReady) {
    grid.put(layout.laneX, y, '○', { fg: Palette.faint });
    grid.segments(
      layout.laneX + 2,
      y,
      [{ fg: Palette.faint, text: issue.labels.join(', ') }],
      layout.nowX - layout.laneX - 3,
    );
    grid.segments(
      layout.nowX,
      y,
      [{ fg: Palette.faint, text: 'not marked ready, so the fleet leaves it' }],
      layout.nowW,
    );
    return;
  }
  if (agent === null) {
    grid.put(layout.laneX, y, '○', { fg: Palette.muted });
    grid.segments(layout.laneX + 2, y, [{ fg: Palette.muted, text: 'ready' }], 10);
    grid.segments(
      layout.nowX,
      y,
      [{ fg: Palette.faint, text: 'waiting for the fleet' }],
      layout.nowW,
    );
    return;
  }
  grid.put(layout.laneX, y, Math.floor(display * 4) % 2 === 0 ? '◐' : '◓', {
    bold: true,
    fg: Palette.agent,
  });
  grid.segments(
    layout.laneX + 2,
    y,
    [{ fg: Palette.agent, text: 'implementing, no PR yet' }],
    layout.nowX - layout.laneX - 3,
  );
  const bar = stepBar(Math.min(4, agent.toolCalls / 3));
  grid.segments(
    layout.nowX,
    y,
    [
      { bold: true, fg: Palette.text, text: 'implement ' },
      { fg: Palette.amber, text: bar.filled },
      { fg: Palette.faint, text: bar.empty },
      { fg: Palette.text, text: `  ${agent.tool} ${agent.target.split('/').pop() ?? ''}` },
    ],
    layout.nowW,
  );
};

const drawMergeFlash = (
  grid: Grid,
  rect: Rect,
  y: number,
  row: PullRequestRow,
  display: number,
): void => {
  if (row.mergedDisplay === null) {
    return;
  }
  const age = display - row.mergedDisplay;
  if (age < 0 || age > 1.3) {
    return;
  }
  const strength =
    age < 0.7 ? (Math.floor(age / 0.12) % 2 === 0 ? 1 : 0.65) : 1 - (age - 0.7) / 0.6;
  const bg = mix(Palette.background, Palette.green, 0.85 * strength);
  grid.paint(rect.x, y, rect.w, { bg, bold: true, fg: strength > 0.4 ? '#04120a' : undefined });
};

const drawConflicts = (
  grid: Grid,
  layout: PipelineLayout,
  ctx: FrameContext,
  rowsY: Map<number, number>,
): void => {
  const open = Object.values(ctx.state.pullRequests).filter(
    row => !row.merged && row.conflict !== '',
  );
  const byFile = new Map<string, PullRequestRow[]>();
  for (const row of open) {
    byFile.set(row.conflict, [...(byFile.get(row.conflict) ?? []), row]);
  }
  const x = layout.laneX + 4 * layout.spacing + 2;
  for (const rows of byFile.values()) {
    const ys = rows
      .map(row => rowsY.get(row.number))
      .filter((y): y is number => y !== undefined)
      .sort((a, b) => a - b);
    if (ys.length < 2) {
      continue;
    }
    const top = ys[0]!;
    const bottom = ys[ys.length - 1]!;
    const started = Math.max(...rows.map(row => row.conflictDisplay ?? 0));
    const travelled = Math.min(bottom - top, Math.floor((ctx.display - started) * 14));
    for (let y = top + 1; y < bottom; y += 1) {
      if (y - top <= travelled) {
        grid.put(x, y, '┊', { fg: Palette.amber });
      }
    }
    const bolt = top + (Math.floor(ctx.display * 10) % (bottom - top + 1));
    grid.put(x, top, '↯', { bold: true, fg: Palette.amber });
    if (travelled >= bottom - top) {
      grid.put(x, bottom, '↯', { bold: true, fg: Palette.amber });
    }
    grid.put(x, bolt, '↯', { bold: true, fg: '#fff7d6' });
  }
};
