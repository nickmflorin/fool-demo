import type { Key } from 'ink';

import { NoKey } from '../keys.ts';

/**
 * Reads a video time written as seconds (`41`, `41.5s`) or minutes and seconds (`0:41`, `1:02.5s`).
 */
export const parseTime = (text: string): number => {
  const clean = text.trim().replace(/s$/, '');
  const parts = clean.split(':').map(Number);
  const seconds = parts.reduce((sum, part) => sum * 60 + part, 0);
  if (parts.some(part => Number.isNaN(part)) || seconds < 0) {
    throw new Error(`not a time: ${text}`);
  }
  return seconds;
};

/**
 * One stretch of the video at one engine speed: `0:20s@x20` is twenty seconds of video at ×20.
 */
export interface SpeedSpan {
  seconds: number;
  speed: number;
}

export const parseSpeeds = (text: string): SpeedSpan[] =>
  text
    .split(',')
    .filter(part => part.trim() !== '')
    .map(part => {
      const match = /^(.+)@x(\d+(?:\.\d+)?)$/.exec(part.trim());
      if (match === null) {
        throw new Error(`a speed is written <duration>@x<speed>, as 0:20s@x20: ${part}`);
      }
      return { seconds: parseTime(match.at(1) ?? ''), speed: Number(match.at(2)) };
    });

/**
 * The speed a timeline gives at a video time; past its end, its last speed holds.
 */
export const speedAt = (spans: readonly SpeedSpan[], at: number, fallback: number): number => {
  let start = 0;
  for (const span of spans) {
    if (at < start + span.seconds) {
      return span.speed;
    }
    start += span.seconds;
  }
  return spans.at(-1)?.speed ?? fallback;
};

/**
 * Returns the video seconds from `at` until the run has moved on by `distance` of its own seconds.
 */
export const secondsUntil = (
  spans: readonly SpeedSpan[],
  at: number,
  distance: number,
  fallback: number,
): number => {
  let left = distance;
  let now = at;
  let end = 0;
  for (const { seconds, speed } of spans) {
    end += seconds;
    if (now < end) {
      if (left <= (end - now) * speed) {
        return now - at + left / speed;
      }
      left -= (end - now) * speed;
      now = end;
    }
  }
  return now - at + left / (spans.at(-1)?.speed ?? fallback);
};

/**
 * Defines a moment of a run that has to fall on a moment of its film.
 */
export interface Landing {
  /**
   * The run's own seconds.
   */
  run: number;
  video: number;
}

/**
 * Returns a timeline whose run reaches each landing at its video time, at one even speed between
 * one and the next, and which keeps to the speeds given after the last of them.
 */
export const landing = (
  spans: readonly SpeedSpan[],
  landings: readonly Landing[],
): readonly SpeedSpan[] => {
  let from: Landing = { run: 0, video: 0 };
  const led = landings.map((to): SpeedSpan => {
    const seconds = to.video - from.video;
    const speed = (to.run - from.run) / seconds;
    if (seconds <= 0 || speed <= 0) {
      throw new Error('the typing times are not in the order the log has the prompts in');
    }
    from = to;
    return { seconds, speed };
  });
  let start = 0;
  const rest = spans.flatMap(({ seconds, speed }, index): SpeedSpan[] => {
    start += seconds;
    const kept = Math.max(0, Math.min(seconds, start - from.video));
    // The last speed holds past its span, so it stays however little of that is left.
    return kept > 0 || index === spans.length - 1 ? [{ seconds: kept, speed }] : [];
  });
  return [...led, ...rest];
};

/**
 * Describes a stretch of the video in which the picked panel alone is at full brightness.
 */
export interface SpotlightSpan {
  from: number;
  to: number;
}

/**
 * Reads the spotlights written `<from>-<to>`, as `0:41s-0:52s,1:10s-1:20s`.
 */
export const parseSpotlights = (text: string): SpotlightSpan[] =>
  text
    .split(',')
    .filter(part => part.trim() !== '')
    .map(part => {
      const times = part.split('-').map(parseTime);
      const from = times.at(0) ?? 0;
      const to = times.at(1) ?? 0;
      if (times.length !== 2 || to <= from) {
        throw new Error(`a spotlight is written <from>-<to>, as 0:41s-0:52s: ${part}`);
      }
      return { from, to };
    });

/**
 * Defines how long a spotlight takes to come up, and to go, in video seconds.
 */
const SpotlightFade = 0.3;

/**
 * Returns how far the spotlight is up at a video time, from 0 to 1.
 */
export const spotlightAt = (spans: readonly SpotlightSpan[], at: number): number =>
  Math.max(
    0,
    ...spans.map(({ from, to }) =>
      Math.min(1, (at - from) / SpotlightFade, (to - at) / SpotlightFade),
    ),
  );

/**
 * A key pressed at a video time.
 */
export interface KeyCue {
  at: number;
  key: string;
}

/**
 * Defines the key names a cue may use beside a single character, as the terminal would send them.
 */
export const NamedKeys: ReadonlyMap<string, { input: string; key: Key }> = new Map([
  ['backtab', { input: '', key: { ...NoKey, shift: true, tab: true } }],
  ['down', { input: '', key: { ...NoKey, downArrow: true } }],
  ['enter', { input: '', key: { ...NoKey, return: true } }],
  ['esc', { input: '', key: { ...NoKey, escape: true } }],
  ['left', { input: '', key: { ...NoKey, leftArrow: true } }],
  ['pagedown', { input: '', key: { ...NoKey, pageDown: true } }],
  ['pageup', { input: '', key: { ...NoKey, pageUp: true } }],
  ['plus', { input: '+', key: NoKey }],
  ['right', { input: '', key: { ...NoKey, rightArrow: true } }],
  ['space', { input: ' ', key: NoKey }],
  ['tab', { input: '', key: { ...NoKey, tab: true } }],
  ['up', { input: '', key: { ...NoKey, upArrow: true } }],
]);

/**
 * Reads key cues written `<time>:<key>`, as `0:41s:tab,0:43s:x`. The time is everything before the
 * last colon.
 */
export const parseKeys = (text: string): KeyCue[] =>
  text
    .split(',')
    .filter(part => part.trim() !== '')
    .map(part => {
      const split = part.lastIndexOf(':');
      if (split <= 0 || split === part.length - 1) {
        throw new Error(`a key cue is written <time>:<key>, as 0:41s:tab: ${part}`);
      }
      const key = part.slice(split + 1).trim();
      if (key.length > 1 && !NamedKeys.has(key)) {
        throw new Error(`no key is named ${key}: ${[...NamedKeys.keys()].join(', ')}`);
      }
      return { at: parseTime(part.slice(0, split)), key };
    })
    .sort((a, b) => a.at - b.at);
