import type { Timeline } from './player.ts';

/**
 * Seconds the title card holds before the log starts to play.
 */
export const TitleSeconds = 1.6;
/**
 * Seconds the summary stays animated after the log's last event.
 */
export const HoldSeconds = 30;

export interface ShowSegment {
  end: number;
  id: 'run' | 'summary' | 'title';
  /**
   * Where the log's display clock stands when the segment starts. A segment off the log's clock does not advance it.
   */
  logStart: number;
  name: string;
  onLog: boolean;
  /**
   * Seconds into the show.
   */
  start: number;
}

export interface Show {
  /**
   * The show's length up to the log's last event, which is what the footer counts to.
   */
  duration: number;
  /**
   * The last second the show can be played to: the summary keeps animating past `duration`.
   */
  end: number;
  segments: ShowSegment[];
  timeline: Timeline;
}

interface SegmentPlan {
  id: ShowSegment['id'];
  length: (timeline: Timeline, summaryAt: number) => number;
  name: string;
  onLog: boolean;
}

/**
 * The demo in order. A segment added here needs a branch in `renderShow` and nothing else.
 */
const Plan: SegmentPlan[] = [
  { id: 'title', length: () => TitleSeconds, name: 'TITLE', onLog: false },
  { id: 'run', length: (_timeline, summaryAt) => summaryAt, name: 'THE RUN', onLog: true },
  {
    id: 'summary',
    length: (timeline, summaryAt) => timeline.displayDuration - summaryAt + HoldSeconds,
    name: 'SUMMARY',
    onLog: true,
  },
];

const summaryStart = (timeline: Timeline): number => {
  const session = timeline.entries.find(entry => entry.event.kind === 'run.started');
  const name = session?.event.kind === 'run.started' ? session.event.session : null;
  const done = timeline.entries.find(
    entry =>
      entry.event.kind === 'run.finished' ||
      (entry.event.kind === 'session.state' &&
        entry.event.state === 'done' &&
        entry.event.session === name),
  );
  return done?.displayAt ?? timeline.displayDuration;
};

export const buildShow = (timeline: Timeline): Show => {
  const summaryAt = summaryStart(timeline);
  const segments: ShowSegment[] = [];
  let start = 0;
  let logStart = 0;
  for (const plan of Plan) {
    const length = Math.max(0, plan.length(timeline, summaryAt));
    segments.push({
      end: start + length,
      id: plan.id,
      logStart,
      name: plan.name,
      onLog: plan.onLog,
      start,
    });
    start += length;
    if (plan.onLog) {
      logStart += length;
    }
  }
  return { duration: start - HoldSeconds, end: start, segments, timeline };
};

export interface Position {
  /**
   * Seconds on the log's display clock.
   */
  display: number;
  local: number;
  segment: ShowSegment;
}

export const locate = (show: Show, at: number): Position => {
  const clamped = Math.min(show.end, Math.max(0, at));
  const segment =
    show.segments.find(entry => clamped < entry.end) ?? show.segments[show.segments.length - 1]!;
  const local = clamped - segment.start;
  return { display: segment.onLog ? segment.logStart + local : segment.logStart, local, segment };
};

/**
 * The show time at which the log's display clock reads `display`.
 */
export const showTimeOf = (show: Show, display: number): number => {
  const segment =
    show.segments.find(
      entry => entry.onLog && display < entry.logStart + (entry.end - entry.start),
    ) ?? show.segments[show.segments.length - 1]!;
  return segment.start + Math.max(0, display - segment.logStart);
};
