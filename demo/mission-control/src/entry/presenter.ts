import type { Preset } from './presets.ts';
import type { ConversationSession } from './session.ts';

import { NoKey } from '../keys.ts';
import { runningAgents } from '../tree.ts';

import { entryKey, focusDeveloper, nextTurn } from './host.ts';
import { promptSeconds } from './typing.ts';

/**
 * Defines how long after a prompt is sent the next developer starts typing, and how long after the
 * screen opens the first one does, where the preset gives no delay of its own.
 */
const DelaySeconds = 1;

/**
 * Defines one thing a presenter did: started the named developer's prompt, or said yes to a
 * question.
 */
export interface PresenterMove {
  at: number;
  detail: string;
  kind: 'answer' | 'type';
}

/**
 * Plans when each developer of a preset starts typing: at the times given, and past those, its
 * delay after the prompt before it was sent.
 */
export const typingTimes = (
  { developers }: Preset,
  given: readonly number[] = [],
): readonly { at: number; name: string }[] => {
  let sentAt = 0;
  return developers.flatMap(({ name, turns }, index) => {
    const turn = turns.at(0);
    if (turn === undefined) {
      return [];
    }
    const at = given.at(index) ?? sentAt + (turn.delay ?? DelaySeconds);
    sentAt = at + promptSeconds(turn.prompt);
    return [{ at, name }];
  });
};

/**
 * Builds the presenter a film or a snapshot plays a preset with: each call starts the prompts due
 * by then, replies once Claude has waited long enough, says yes to each question that has, and
 * returns what it did.
 */
export const createPresenter = (
  { entry, world }: ConversationSession,
  { answerAfter, typeAt }: { answerAfter: number; typeAt?: readonly number[] },
): ((at: number) => readonly PresenterMove[]) => {
  const times = new Map(
    entry.preset === null
      ? []
      : typingTimes(entry.preset, typeAt).map(({ at, name }) => [name, at]),
  );
  const waiting = new Map<string, number>();

  /* Returns whether something has been waiting on the presenter for `delay`, from the first call
     that saw it. */
  const waited = (id: string, at: number, delay: number): boolean => {
    waiting.set(id, waiting.get(id) ?? at);
    return at - (waiting.get(id) ?? at) >= delay;
  };
  return at => {
    const due = entry.tiles.filter(tile => {
      const turn = nextTurn(entry, tile);
      if (turn === undefined || tile.typing !== null) {
        waiting.delete(tile.login);
        return false;
      }
      const first = times.get(tile.name);
      return first === undefined ? waited(tile.login, at, turn.delay ?? answerAfter) : first <= at;
    });
    for (const { login, name } of due) {
      times.delete(name);
      focusDeveloper(entry, login);
      entryKey(entry, world, 'p', NoKey, at, 1);
    }
    const ripe = world.prompts().filter(({ id }) => waited(id, at, answerAfter));
    for (const { id } of ripe) {
      world.answer(id, 'once');
    }
    return [
      ...due.map(({ name }): PresenterMove => ({ at, detail: name, kind: 'type' })),
      ...ripe.map(({ text }): PresenterMove => ({ at, detail: `yes: ${text}`, kind: 'answer' })),
    ];
  };
};

/**
 * Tells whether a conversation has nothing left to show: every rehearsed prompt is sent, no
 * question is open, and no agent or check is still at work.
 */
const isSettled = ({ engine, entry, world }: ConversationSession): boolean =>
  entry.tiles.every(({ turns, typing }) => turns.length === 0 && typing === null) &&
  world.prompts().length === 0 &&
  runningAgents(engine.run.state.tree, null) === 0 &&
  Object.values(engine.run.state.pullRequests).every(({ checks }) => checks !== 'pending');

/**
 * Defines how long, on the run's clock, a conversation has nothing to show before it is over: twice
 * the minute the engine can wait between one step and the question that follows it.
 */
const SettledSeconds = 120;

/**
 * Builds the check a film ends on, asked once a frame: whether the conversations are over.
 */
export const createEnding = (session: ConversationSession): (() => boolean) => {
  let workedAt = 0;
  return () => {
    if (!isSettled(session)) {
      workedAt = session.world.time;
    }
    return session.world.time - workedAt >= SettledSeconds;
  };
};
