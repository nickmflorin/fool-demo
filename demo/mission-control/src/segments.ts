import type { Timeline } from './player.ts';

export interface ShowSegment {
  end: number;
  id: 'run';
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
   * The last second the show can be played to, where it stops on the run's last frame.
   */
  end: number;
  segments: ShowSegment[];
  timeline: Timeline;
}

/**
 * The show is the run alone, from its first event to its last: no card before it and none after, so it ends on the
 * desk with every panel still showing what happened.
 */
export const buildShow = (timeline: Timeline): Show => {
  const end = timeline.displayDuration;
  return {
    duration: end,
    end,
    segments: [{ end, id: 'run', logStart: 0, name: 'THE RUN', onLog: true, start: 0 }],
    timeline,
  };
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
