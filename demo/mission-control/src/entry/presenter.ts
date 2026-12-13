import type { Tile } from './host.ts';
import type { Preset } from './presets.ts';
import type { ConversationSession } from './session.ts';

import { NoKey } from '../keys.ts';
import { runningAgents } from '../tree.ts';

import { entryKey, focusDeveloper, nextPrompt, questionFor } from './host.ts';
import { promptSeconds } from './typing.ts';

/**
 * Defines how long after a prompt is sent the next developer starts typing, and how long after the
 * screen opens the first one does, where the preset gives no delay of its own.
 */
const DelaySeconds = 1;

/**
 * Defines the keys that say yes to a question, with the seconds each is pressed after the first, so
 * the answer stands in the input long enough to be read before it is sent.
 */
const YesKeys: readonly { after: number; input: string }[] = [
  { after: 0, input: 'y' },
  { after: 0.12, input: 'e' },
  { after: 0.26, input: 's' },
  { after: 1.1, input: '\r' },
];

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
 * by then, types yes to each question that has waited long enough, one at a time, moves to a tile
 * whose reply types itself, and returns what it did.
 */
export const createPresenter = (
  { engine, entry, world }: ConversationSession,
  { answerAfter, typeAt }: { answerAfter: number; typeAt?: readonly number[] },
): ((at: number) => readonly PresenterMove[]) => {
  const times = new Map(
    entry.preset === null
      ? []
      : typingTimes(entry.preset, typeAt).map(({ at, name }) => [name, at]),
  );
  const waiting = new Map<string, number>();
  /* A question stays on screen until the run next plays, so one answered as it paused is still open
     to look at. */
  const answered = new Set<string>();
  const seen = new WeakSet<NonNullable<Tile['typing']>>();
  let answering: null | { id: string; left: typeof YesKeys; since: number; tile: Tile } = null;

  const press = (login: string, input: string, key: typeof NoKey, at: number): void => {
    focusDeveloper(entry, login);
    entryKey(entry, world, input, key, at, 1);
  };

  /* Types on at the answer under way, and returns the question once it is answered. One that closed
     on its own takes what was typed with it. */
  const typeAnswer = (at: number): PresenterMove[] => {
    if (answering === null) {
      return [];
    }
    const question = questionFor(entry, answering.tile);
    if (question?.id !== answering.id) {
      press(answering.tile.login, '', { ...NoKey, escape: true }, at);
      answering = null;
      return [];
    }
    if (engine.paused) {
      /* Nobody answers while the screen is held on something else: what is typed goes, and the
         answer starts over once the run plays. */
      press(answering.tile.login, '', { ...NoKey, escape: true }, at);
      answering = null;
      return [];
    }
    const elapsed = at - answering.since;
    while (answering.left.length > 0 && elapsed >= answering.left[0].after) {
      const [{ input }] = answering.left;
      press(answering.tile.login, input, { ...NoKey, return: input === '\r' }, at);
      answering.left = answering.left.slice(1);
    }
    if (answering.left.length > 0) {
      return [];
    }
    answering = null;
    answered.add(question.id);
    return [{ at, detail: `yes: ${question.prompt}`, kind: 'answer' }];
  };

  /* Returns whether something has been waiting on the presenter for `delay`, from the first call
     that saw it. */
  const waited = (id: string, at: number, delay: number): boolean => {
    waiting.set(id, waiting.get(id) ?? at);
    return at - (waiting.get(id) ?? at) >= delay;
  };
  return at => {
    const due = entry.tiles.filter(tile => {
      const turn = nextPrompt(tile);
      if (turn === undefined || tile.typing !== null || tile === answering?.tile) {
        waiting.delete(tile.login);
        return false;
      }
      const first = times.get(tile.name);
      return first === undefined ? waited(tile.login, at, turn.delay ?? answerAfter) : first <= at;
    });
    for (const { login, name } of due) {
      times.delete(name);
      press(login, 'p', NoKey, at);
    }
    const started = entry.tiles.filter(({ typing }) => typing !== null && !seen.has(typing));
    for (const { login, typing } of started) {
      if (typing !== null) {
        seen.add(typing);
        focusDeveloper(entry, login);
      }
    }
    const ripe = entry.tiles.flatMap(tile => {
      const question = questionFor(entry, tile);
      return question !== undefined &&
        !engine.paused &&
        !answered.has(question.id) &&
        waited(question.id, at, answerAfter) &&
        tile.typing === null &&
        tile.input === ''
        ? [{ id: question.id, tile }]
        : [];
    });
    const next = ripe.at(0);
    if (answering === null && next !== undefined) {
      answering = { ...next, left: YesKeys, since: at };
    }
    return [
      ...started.map(({ name }): PresenterMove => ({ at, detail: name, kind: 'type' })),
      ...typeAnswer(at),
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
