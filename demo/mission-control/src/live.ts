import { closeSync, openSync, readSync, statSync } from 'node:fs';
import { basename, isAbsolute, relative } from 'node:path';

import type { RunEvent } from './events.ts';
import type { TimedEvent } from './player.ts';
import type { Desk, ProfileBadge } from './render/context.ts';
import type { Grid } from './render/grid.ts';
import type { BoardState } from './state.ts';

import { parseRunEvent } from './events.ts';
import { renderShow } from './render/frame.ts';
import { foldEntries, initialState, reduce } from './state.ts';

/**
 * A log whose first event is further from the wall clock than this was not written live, so it plays as it arrives.
 */
const RealTimeWindowMs = 6 * 3600 * 1000;
/**
 * Seconds the summary waits after the run says it finished.
 */
const SummaryDelay = 3;

/**
 * Reads what another process appends to a JSON Lines file. It polls the size rather than watching the file, keeps a
 * partial last line until its newline arrives, waits while the file is missing, and starts over if the file shrinks.
 */
export class LogTail {
  /**
   * Lines that did not parse, kept so the screen can say so rather than stop.
   */
  skipped = 0;
  private offset = 0;
  private partial = '';

  constructor(readonly path: string) {}

  /**
   * The events appended since the last poll, and whether the file was replaced (shrank) since then.
   */
  poll(): { events: RunEvent[]; missing: boolean; restarted: boolean } {
    let size: number;
    try {
      size = statSync(this.path).size;
    } catch {
      return { events: [], missing: true, restarted: false };
    }
    let restarted = false;
    if (size < this.offset) {
      this.offset = 0;
      this.partial = '';
      restarted = true;
    }
    if (size === this.offset) {
      return { events: [], missing: false, restarted };
    }
    const length = size - this.offset;
    const buffer = Buffer.alloc(length);
    const fd = openSync(this.path, 'r');
    try {
      readSync(fd, buffer, 0, length, this.offset);
    } finally {
      closeSync(fd);
    }
    this.offset = size;
    const text = this.partial + buffer.toString('utf8');
    const lines = text.split('\n');
    this.partial = lines.pop() ?? '';
    const events: RunEvent[] = [];
    for (const line of lines) {
      if (line.trim() === '') {
        continue;
      }
      try {
        events.push(parseRunEvent(line));
      } catch {
        this.skipped += 1;
      }
    }
    return { events, missing: false, restarted };
  }
}

/**
 * A run followed as it happens. Its clock is the wall clock: an event is placed at the second it was stamped, when the
 * log was written live, or at the second it arrived otherwise, so a run plays at its own pace and never ahead of now.
 */
export interface LiveRun {
  /**
   * Wall-clock milliseconds that display second 0 stands for; null until the first event arrives.
   */
  anchor: null | number;
  entries: TimedEvent[];
  firstAt: number;
  missing: boolean;
  path: string;
  realTime: boolean;
  /**
   * The path as the screen names it: relative to where the control room was started, never the home directory's.
   */
  shown: string;
  state: BoardState;
}

/**
 * A path to put on screen: relative to the working directory when it lies under it, otherwise the file name alone.
 */
const shownPath = (path: string): string => {
  if (!isAbsolute(path)) {
    return path;
  }
  const near = relative(process.cwd(), path);
  return near !== '' && !near.startsWith('..') && !isAbsolute(near) ? near : basename(path);
};

export const startLive = (path: string): LiveRun => ({
  anchor: null,
  entries: [],
  firstAt: 0,
  missing: true,
  path,
  realTime: false,
  shown: shownPath(path),
  state: initialState(),
});

/**
 * The display second the wall clock reads now.
 */
export const liveNow = (live: LiveRun, nowMs: number): number =>
  live.anchor === null ? 0 : Math.max(0, (nowMs - live.anchor) / 1000);

/**
 * Adds the events that arrived at `nowMs`, folding each into the state as it lands.
 */
export const appendLive = (live: LiveRun, events: RunEvent[], nowMs: number): LiveRun => {
  if (events.length === 0) {
    return live;
  }
  let { anchor, firstAt, realTime, state } = live;
  const entries = live.entries.slice();
  for (const event of events) {
    const stamped = Date.parse(event.at);
    if (anchor === null) {
      firstAt = Number.isFinite(stamped) ? stamped : nowMs;
      realTime = Number.isFinite(stamped) && Math.abs(nowMs - stamped) < RealTimeWindowMs;
      anchor = realTime ? firstAt : nowMs;
    }
    const now = (nowMs - anchor) / 1000;
    const previous = entries[entries.length - 1]?.displayAt ?? 0;
    const at =
      realTime && Number.isFinite(stamped) ? Math.min(now, (stamped - anchor) / 1000) : now;
    const displayAt = Math.max(previous, at);
    const logAt = Number.isFinite(stamped) ? Math.max(0, (stamped - firstAt) / 1000) : displayAt;
    entries.push({ displayAt, event, logAt });
    state = reduce(state, event, logAt, displayAt);
  }
  return { ...live, anchor, entries, firstAt, missing: false, realTime, state };
};

/**
 * Polls the tail and returns the run with whatever arrived, starting over when the file was replaced.
 */
export const pollLive = (live: LiveRun, tail: LogTail, nowMs: number): LiveRun => {
  const { events, missing, restarted } = tail.poll();
  const base = restarted ? startLive(live.path) : live;
  if (missing) {
    return base.entries.length === 0 ? { ...base, missing: true } : base;
  }
  return appendLive({ ...base, missing: false }, events, nowMs);
};

export interface LiveUi {
  cols: number;
  desk: Desk;
  focused: boolean;
  paused: boolean;
  profile?: ProfileBadge;
  rows: number;
  selected: null | string;
  /**
   * What the screen knows of the recorder: nothing recording, a run it started, or the stop question.
   */
  run?: { idle: boolean; recording: boolean; stopping: boolean };
}

/**
 * One frame of a live run at display second `display`, through the same screens the replay draws.
 */
export const drawLive = (live: LiveRun, display: number, ui: LiveUi): Grid => {
  const { entries, state } = live;
  const last = entries[entries.length - 1];
  const finished = state.finished;
  const runClock =
    last === undefined
      ? 0
      : finished || ui.paused
        ? last.logAt
        : last.logAt + Math.max(0, display - last.displayAt);
  const summaryAt = state.summaryDisplay;
  const summary = finished && summaryAt !== null && display >= summaryAt + SummaryDelay;
  return renderShow({
    cols: ui.cols,
    desk: ui.desk,
    display,
    displayDuration: display,
    factor: 1,
    focused: ui.focused,
    live: {
      finished,
      idle: ui.run?.idle,
      missing: live.missing,
      path: live.shown,
      recording: ui.run?.recording,
      stopping: ui.run?.stopping,
      waiting: entries.length === 0,
    },
    paused: ui.paused,
    profile: ui.profile,
    rows: ui.rows,
    runClock,
    runDuration: 0,
    selected: ui.selected,
    show: {
      active: summary ? 'summary' : 'run',
      at: display,
      duration: display,
      local: summary && summaryAt !== null ? display - summaryAt - SummaryDelay : display,
      segments: [
        { id: 'run', name: 'LIVE' },
        { id: 'summary', name: 'SUMMARY' },
      ],
    },
    speed: 1,
    state,
  });
};

/**
 * A live frame for the snapshot command and the frame check: the log's events arrive on the scripted schedule, as the
 * simulator writes them, and the frame is drawn `at` seconds after the first one.
 */
export const liveFrameAt = (scheduled: readonly TimedEvent[], at: number, ui: LiveUi): Grid => {
  const arrived = scheduled.filter(entry => entry.displayAt <= at);
  const live: LiveRun = {
    ...startLive('recordings/live.jsonl'),
    anchor: 0,
    entries: arrived.map(entry => ({ ...entry, logAt: entry.displayAt })),
    missing: false,
    realTime: true,
    state: foldEntries(
      arrived.map(entry => ({ ...entry, logAt: entry.displayAt })),
      arrived.length,
    ),
  };
  return drawLive(live, at, ui);
};
