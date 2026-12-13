import type { RecordedWords } from './recording.ts';
import type { Tile } from '../entry/host.ts';
import type { PresenterMove } from '../entry/presenter.ts';
import type { ConversationSession } from '../entry/session.ts';

import { focusDeveloper } from '../entry/host.ts';
import { promptSeconds } from '../entry/typing.ts';

/**
 * Defines the words being typed in a tile: how long they take at a person's pace, and the video
 * seconds there were for it when they started.
 */
interface Typing {
  natural: number;
  room: number;
  words: RecordedWords;
}

/**
 * Defines how many seconds short of a person's time words are typed before the cue sheet says so.
 */
const NoticedSeconds = 1;

/**
 * Defines the seconds on either side of a prompt's end that keep it in the tile or send it.
 */
const SendMoment = 0.01;

/**
 * Defines how many characters of the words a cue quotes.
 */
const ShownText = 60;

/**
 * Returns a cue's words for what starts being typed, with the time it lacks where a person would
 * need longer.
 */
const typedAs = ({ natural, room, words: { text } }: Typing, name: string): string =>
  [
    `${name}: ${text.length > ShownText ? `${text.slice(0, ShownText - 1)}…` : text}`,
    ...(natural - room >= NoticedSeconds
      ? [`(typed in ${room.toFixed(1)}s; a person takes ${natural.toFixed(1)}s)`]
      : []),
  ].join(' ');

/**
 * Returns how far into a person's time for the words their typing has come. They stand whole in the
 * tile until the run has them, and a moment past their end is what has the tile send them.
 */
const spentOn = ({ natural, room, words: { at } }: Typing, time: number, left: number): number =>
  time >= at
    ? natural + SendMoment
    : Math.min(
        natural - SendMoment,
        natural * (1 - Math.min(1, left / Math.max(room, SendMoment))),
      );

/**
 * Builds the typist of a recorded run, called once a frame after the run has moved on. A log has
 * what each developer sent and when, so the typist starts early enough to finish as it was sent,
 * and types faster where the run gives a person too little time for it.
 *
 * @param {Function} secondsUntil Returns the video seconds from now until the run reaches a time.
 */
export const createTypist = (
  { entry, world }: Pick<ConversationSession, 'entry' | 'world'>,
  words: readonly RecordedWords[],
  secondsUntil: (now: number, at: number) => number,
): ((now: number) => PresenterMove[]) => {
  const waiting = new Map(
    entry.tiles.map(({ login }) => [login, words.filter(said => said.login === login)]),
  );
  const typing = new Map<string, Typing>();

  /* Starts what a tile types next, where it is time for it, and returns what started. */
  const start = (tile: Tile, now: number): PresenterMove[] => {
    const next = waiting.get(tile.login)?.at(0);
    if (next === undefined || typing.has(tile.login) || world.time < next.from) {
      return [];
    }
    const started = {
      natural: promptSeconds(next.text),
      room: Math.max(0, secondsUntil(now, next.at)),
      words: next,
    };
    if (started.room > started.natural) {
      return [];
    }
    typing.set(tile.login, started);
    focusDeveloper(entry, tile.login);
    return [{ at: now, detail: typedAs(started, tile.name), kind: next.kind }];
  };

  const typeOn = (tile: Tile, now: number): void => {
    const current = typing.get(tile.login);
    if (current === undefined) {
      return;
    }
    tile.typing = {
      isReply: false,
      since: now - spentOn(current, world.time, secondsUntil(now, current.words.at)),
      turn: { prompt: current.words.text },
    };
    if (world.time >= current.words.at) {
      typing.delete(tile.login);
      waiting.set(tile.login, (waiting.get(tile.login) ?? []).slice(1));
    }
  };
  return now =>
    entry.tiles.flatMap(tile => {
      const started = start(tile, now);
      typeOn(tile, now);
      return started;
    });
};
