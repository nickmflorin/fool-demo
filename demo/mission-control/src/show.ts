import type { Desk, ProfileBadge } from './render/context.ts';
import type { Grid } from './render/grid.ts';
import type { Show } from './segments.ts';
import type { BoardState } from './state.ts';

import { lastIndexAtOrBefore, runClockAt } from './player.ts';
import { renderShow } from './render/frame.ts';
import { locate } from './segments.ts';
import { foldEntries } from './state.ts';

export interface ShowUi {
  cols: number;
  desk: Desk;
  focused: boolean;
  /**
   * The pause point the run stands at, if any.
   */
  halt?: null | { pr: null | number; reason: string };

  paused: boolean;
  profile?: ProfileBadge;
  rows: number;
  selected: null | string;
  speed: number;
}

/**
 * The state the log has reached at a show time, folded from the start. The live player folds incrementally instead.
 */
export const stateAt = (show: Show, at: number): BoardState => {
  const { display } = locate(show, at);
  return foldEntries(show.timeline.entries, lastIndexAtOrBefore(show.timeline, display) + 1);
};

export const drawShow = (show: Show, state: BoardState, at: number, ui: ShowUi): Grid => {
  const position = locate(show, at);
  const { timeline } = show;
  return renderShow({
    cols: ui.cols,
    desk: ui.desk,
    display: position.display,
    displayDuration: timeline.displayDuration,
    factor: timeline.factor,
    focused: ui.focused,
    halt: ui.halt ?? undefined,
    paused: ui.paused,
    profile: ui.profile,
    rows: ui.rows,
    runClock: runClockAt(timeline, position.display),
    runDuration: timeline.logDuration,
    selected: ui.selected,
    show: {
      active: position.segment.id,
      at: Math.min(at, show.duration),
      duration: show.duration,
      local: position.local,
      segments: show.segments.map(segment => ({ id: segment.id, name: segment.name })),
    },
    speed: ui.speed,
    state,
  });
};
