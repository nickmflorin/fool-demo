import type { Developer } from '../../../sim/types.mts';
import type { RunEvent } from '../events.ts';
import type { RunProfile } from '../profiles.ts';
import type { ProfileBadge } from '../render/context.ts';

import { shownProfile } from '../agents/live.ts';
import { loadLog } from '../player.ts';

import { withPausePoints } from './pause-points.ts';

/**
 * Defines something a developer typed in a recorded run, with its times in seconds of the log.
 */
export interface RecordedWords {
  /**
   * The instant it was sent.
   */
  at: number;
  /**
   * The earliest it can have been typed: the end of the turn before it, or the question it answers.
   */
  from: number;
  kind: 'answer' | 'type';
  login: string;
  text: string;
}

/**
 * Defines a recorded run as a film plays it.
 */
export interface Recording {
  developers: readonly Developer[];
  events: readonly RunEvent[];
  /**
   * Whether it was played by real agents, or a recording of them, at the speed they worked.
   */
  isRealTime: boolean;
  /**
   * What the header says of the run.
   */
  profile: ProfileBadge;
  words: readonly RecordedWords[];
}

type EventOf<Kind extends RunEvent['kind']> = RunEvent & { kind: Kind };

/**
 * Returns the events of one kind, in their order.
 */
export const eventsOf = <Kind extends RunEvent['kind']>(
  events: readonly RunEvent[],
  kind: Kind,
): EventOf<Kind>[] => events.filter((event): event is EventOf<Kind> => event.kind === kind);

/**
 * Returns the developers who talk in a log: none where nobody does, since its run has no
 * conversations to show.
 */
const developersIn = (events: readonly RunEvent[]): Developer[] =>
  events.some(({ kind }) => kind === 'chat.prompt')
    ? (eventsOf(events, 'run.started').at(0)?.developers ?? []).map(({ login, name }) => ({
        id: login,
        name,
        works: 'agents',
      }))
    : [];

// cspell:ignore toolu
/**
 * Tells whether a run had real Claude sessions in it. The log of one names each tool call as
 * Claude's API did, and the recording a rehearsal plays has those names replaced.
 */
const hadRealSessions = (events: readonly RunEvent[]): boolean =>
  events.some(event => event.kind === 'chat.tool' && /(?:^|:)toolu_/.test(event.id));

/**
 * Returns the seconds from a log's first event to another.
 */
export const secondsInto = (events: readonly RunEvent[], event: RunEvent): number =>
  (Date.parse(event.at) - Date.parse((events.at(0) ?? event).at)) / 1000;

/**
 * Tells whether an event leaves a developer free to type their next words.
 */
const isFreeing = (event: RunEvent, login: string): boolean =>
  'developer' in event &&
  event.developer === login &&
  (event.kind === 'chat.answered' ||
    event.kind === 'chat.prompt' ||
    (event.kind === 'chat.turn' && event.state === 'yours'));

/**
 * Returns everything the developers typed, in the order it was sent.
 */
const wordsIn = (events: readonly RunEvent[]): RecordedWords[] => {
  const asked = new Map(
    eventsOf(events, 'chat.question').map(event => [event.id, secondsInto(events, event)]),
  );
  return [
    ...eventsOf(events, 'chat.answered').map((event): RecordedWords => {
      const at = secondsInto(events, event);
      return {
        at,
        from: asked.get(event.id) ?? at,
        kind: 'answer',
        login: event.developer,
        text: event.answer,
      };
    }),
    ...eventsOf(events, 'chat.prompt').map((event): RecordedWords => {
      const freed = events
        .slice(0, events.indexOf(event))
        .findLast(earlier => isFreeing(earlier, event.developer));
      return {
        at: secondsInto(events, event),
        from: freed === undefined ? 0 : secondsInto(events, freed),
        kind: 'type',
        login: event.developer,
        text: event.text,
      };
    }),
  ].toSorted((one, other) => one.at - other.at);
};

/**
 * Reads a run's log to be filmed. What was real in it is read from the log, so a rehearsal is never
 * shown as the real thing.
 */
export const readRecording = (
  file: string,
  profiles: Readonly<Record<RunProfile['agents'], RunProfile>>,
): Recording => {
  const events = withPausePoints(loadLog(file));
  const isRealTime = eventsOf(events, 'run.started').at(0)?.scenario === 'live';
  return {
    developers: developersIn(events),
    events,
    isRealTime,
    profile: shownProfile(profiles[isRealTime ? 'live' : 'scripted'], !hadRealSessions(events)),
    words: wordsIn(events),
  };
};
