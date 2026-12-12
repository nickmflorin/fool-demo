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
