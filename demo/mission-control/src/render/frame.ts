import type { FrameContext } from './context.ts';
import type { Segment } from './grid.ts';

import { centered, drawFooter, drawHeader, drawToasts, drawTooSmall, panel } from './chrome.ts';
import { MinColumns, MinRows } from './context.ts';
import { drawDesk } from './desk.ts';
import { Grid } from './grid.ts';
import { Palette } from './theme.ts';

/**
 * Draws the live screen before the first event: what it is waiting for, and how to start something
 * to watch.
 */
const drawLiveWaiting = (
  grid: Grid,
  ctx: FrameContext,
  live: NonNullable<FrameContext['live']>,
): void => {
  drawHeader(grid, ctx);
  const dots = '.'.repeat(1 + (Math.floor(ctx.display * 2) % 3));
  const middle = Math.floor(ctx.rows / 2) - 3;
  const lines: Segment[][] = [
    [
      {
        bold: true,
        fg: Palette.title,
        text:
          live.idle === true
            ? `Waiting for a run to start${dots}`
            : live.recording === true
              ? `Starting the run: waiting for its first event${dots}`
              : live.missing
                ? `Waiting for ${live.path} to appear${dots}`
                : `Waiting for the first event in ${live.path}${dots}`,
      },
    ],
    [],
    [
      {
        fg: Palette.muted,
        text: 'The screens fill in as the run writes its log, one event at a time.',
      },
    ],
    ...(live.idle === true
      ? [
          [],
          [
            { fg: Palette.muted, text: 'Press ' },
            { bold: true, fg: Palette.title, text: 'm' },
            { fg: Palette.muted, text: ', then ' },
            { bold: true, fg: Palette.title, text: 'a' },
            { fg: Palette.muted, text: ', to start the agents.' },
          ],
        ]
      : []),
    ...(live.recording === true || live.idle === true
      ? []
      : [
          [],
          [
            {
              fg: Palette.muted,
              text: 'To watch a scripted run as if it were live, in another terminal:',
            },
          ],
          [
            {
              bold: true,
              fg: Palette.accent,
              /* The script's first argument is the log it reads; the second is the one this screen
                 follows. */
              text:
                'yarn workspace @larder/demo mission-control:simulate ' +
                `mission-control/recordings/scenario-v2.jsonl ${live.path}`,
            },
          ],
        ]),
  ];
  lines.forEach((line, index) => centered(grid, middle + index, line));
  drawFooter(grid, ctx);
};

export const tooSmall = (cols: number, rows: number): boolean =>
  cols < MinColumns || rows < MinRows;

/**
 * One frame of the demo: the desk, or the live screen waiting for its first event.
 */
export const renderShow = (ctx: FrameContext): Grid => {
  if (tooSmall(ctx.cols, ctx.rows)) {
    return drawTooSmall(ctx.cols, ctx.rows, MinColumns, MinRows);
  }
  const grid = new Grid(ctx.cols, ctx.rows);
  if (ctx.live?.waiting === true) {
    drawLiveWaiting(grid, ctx, ctx.live);
  } else {
    /* A toast is one line in the header's blank span, where it covers nothing. Where that span is
       too short, it covers the header's counters for as long as it shows, and never the footer's
       keys. */
    const map = drawDesk(grid, ctx);
    const area =
      map.gap.w >= 30
        ? { h: 1, w: map.gap.w, x: map.gap.x, y: 0 }
        : { h: 1, w: Math.max(0, ctx.cols - map.gap.x - 1), x: map.gap.x, y: 0 };
    drawToasts(grid, ctx, area);
  }
  return grid;
};

export { panel };
