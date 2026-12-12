import type { Preset } from './presets.ts';
import type { ConversationSession } from './session.ts';

import { NoKey } from '../keys.ts';

import { entryKey, focusDeveloper } from './host.ts';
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
 * by then and says yes to each question that has waited long enough, and returns what it did.
 */
export const createPresenter = (
  { entry, world }: ConversationSession,
  { answerAfter, typeAt }: { answerAfter: number; typeAt?: readonly number[] },
): ((at: number) => readonly PresenterMove[]) => {
  const times = entry.preset === null ? [] : typingTimes(entry.preset, typeAt);
  const started = new Set<string>();
  const asked = new Map<string, number>();
  return at => {
    const due = times.filter(time => time.at <= at && !started.has(time.name));
    for (const { name } of due) {
      started.add(name);
      const tile = entry.tiles.find(row => row.name === name);
      if (tile !== undefined) {
        focusDeveloper(entry, tile.login);
        entryKey(entry, world, 'p', NoKey, at, 1);
      }
    }
    for (const { id } of world.prompts()) {
      asked.set(id, asked.get(id) ?? at);
    }
    const ripe = world.prompts().filter(({ id }) => at - (asked.get(id) ?? at) >= answerAfter);
    for (const { id } of ripe) {
      world.answer(id, 'once');
    }
    return [
      ...due.map(({ name }): PresenterMove => ({ at, detail: name, kind: 'type' })),
      ...ripe.map(({ text }): PresenterMove => ({ at, detail: `yes: ${text}`, kind: 'answer' })),
    ];
  };
};
