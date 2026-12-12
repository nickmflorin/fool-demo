import { readFileSync } from 'node:fs';

import type { RunEvent } from './events.ts';

import { parseRunEvent } from './events.ts';

export interface TimedEvent {
  displayAt: number;
  event: RunEvent;
  logAt: number;
}

export interface Timeline {
  clamped: number;
  displayDuration: number;
  entries: TimedEvent[];
  factor: number;
  logDuration: number;
  startMs: number;
}

export interface TimelineOptions {
  duration: null | number;
  maxGap: number;
  speed: number;
}

export const loadLog = (path: string): RunEvent[] =>
  readFileSync(path, 'utf8')
    .split('\n')
    .filter(line => line.trim().length > 0)
    .map(parseRunEvent)
    .map((event, index) => ({ event, index }))
    .sort(
      (a, b) =>
        Date.parse(a.event.at) - Date.parse(b.event.at) ||
        a.event.seq - b.event.seq ||
        a.index - b.index,
    )
    .map(({ event }) => event);

const displayedLength = (gaps: number[], factor: number, maxGap: number): number =>
  gaps.reduce((sum, gap) => sum + Math.min(gap / factor, maxGap), 0);

const solveFactor = (gaps: number[], duration: number, maxGap: number): number => {
  const logDuration = gaps.reduce((sum, gap) => sum + gap, 0);
  if (logDuration <= 0) {
    return 1;
  }
  if (gaps.length * maxGap <= duration) {
    return logDuration / duration;
  }
  let low = 1e-6;
  let high = logDuration / duration;
  while (displayedLength(gaps, high, maxGap) > duration) {
    high *= 2;
  }
  for (let round = 0; round < 200; round += 1) {
    const middle = (low + high) / 2;
    if (displayedLength(gaps, middle, maxGap) > duration) {
      low = middle;
    } else {
      high = middle;
    }
  }
  return high;
};

export const buildTimeline = (events: RunEvent[], given: TimelineOptions): Timeline => {
  if (events.length === 0) {
    throw new Error('The log holds no events.');
  }
  // The engine paces a log with work tree events itself, so it plays as written: real time, no gap shortened.
  const options = events.some(event => event.kind === 'node.started')
    ? { duration: null, maxGap: Number.POSITIVE_INFINITY, speed: 1 }
    : given;
  const startMs = Date.parse(events[0]!.at);
  const logOffsets = events.map(event => (Date.parse(event.at) - startMs) / 1000);
  const gaps = logOffsets.map((offset, index) =>
    index === 0 ? 0 : offset - logOffsets[index - 1]!,
  );
  const factor =
    options.duration === null ? options.speed : solveFactor(gaps, options.duration, options.maxGap);
  const displayGaps = gaps.map(gap => Math.min(gap / factor, options.maxGap));
  const rawTotal = displayGaps.reduce((sum, gap) => sum + gap, 0);
  const normalize = options.duration !== null && rawTotal > 0 ? options.duration / rawTotal : 1;
  let displayAt = 0;
  const entries = events.map((event, index) => {
    displayAt += displayGaps[index]! * normalize;
    return { displayAt, event, logAt: logOffsets[index]! };
  });
  return {
    clamped: gaps.filter(gap => gap / factor > options.maxGap).length,
    displayDuration: displayAt,
    entries,
    factor: factor / normalize,
    logDuration: logOffsets[logOffsets.length - 1]!,
    startMs,
  };
};

export const lastIndexAtOrBefore = (timeline: Timeline, display: number): number => {
  const { entries } = timeline;
  let low = 0;
  let high = entries.length - 1;
  let found = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (entries[middle]!.displayAt <= display) {
      found = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return found;
};

export const runClockAt = (timeline: Timeline, display: number): number => {
  const { entries } = timeline;
  const index = lastIndexAtOrBefore(timeline, display);
  if (index < 0) {
    return 0;
  }
  const current = entries[index]!;
  const next = entries[index + 1];
  if (next === undefined || next.displayAt <= current.displayAt) {
    return current.logAt;
  }
  const fraction = (display - current.displayAt) / (next.displayAt - current.displayAt);
  return current.logAt + (next.logAt - current.logAt) * Math.min(1, Math.max(0, fraction));
};
