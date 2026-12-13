import type { SimEvent } from '../../sim/events.mts';
import type { World } from '../../sim/types.mts';

import { Nick, Teammate } from '../../sim/scenario.mts';
import { createWorld } from '../../sim/world.mts';

/**
 * Defines what each developer of preset 1 types, with the issues numbered as the conversation's
 * board has them: the first at the start, and each later one once the turn is theirs again.
 */
export const PresetOne = {
  [Nick]: [
    'read issue 1 and plan the implementation',
    'also cover a threshold of zero, and keep the boundary test in reorder.test.mts',
    'looks good, proceed. Open a PR and self review it, then plan issue 2, stack it on top and ' +
      'proceed without waiting for me. Meanwhile my teammate @nicksfriend-ai is working on ' +
      'issue 7, listing the items that expire within a number of days. Once their PR is open ' +
      'and in the review queue, please review it',
  ],
  [Teammate]: [
    'open a draft PR with a plan for issue 7',
    'also say what happens to an item with no expiry date',
    'the plan is settled, start. Do a self review when the code is in. @nickmflorin is fixing ' +
      'the low-stock boundary in issue 1 and stacking issue 2 on it. Once his PRs are open and ' +
      'ready for review, please review them',
  ],
} as const satisfies Record<string, readonly string[]>;

/**
 * Defines how long after a turn is theirs a developer has typed their next words, and after a
 * question their yes, in seconds of the run.
 */
const ReplySeconds = 20;
const AnswerSeconds = 30;

/**
 * Plays preset 1 until its three pull requests are merged or the limit passes, calling `onTick`
 * after each second with what happened in it.
 */
export const playPresetOne = (
  onTick: (world: World, events: readonly SimEvent[]) => void = () => undefined,
  limit = 140 * 60,
): { events: SimEvent[]; world: World } => {
  const world = createWorld({ mode: 'manual', scenario: 'conversation', seed: 7 });
  const players = [Nick, Teammate].map((id, index) => ({
    dueAt: index * 30,
    id,
    isWorking: false,
    left: [...PresetOne[id]],
  }));
  const asked = new Map<string, number>();
  const events: SimEvent[] = [];
  let merged = 0;
  while (merged < 3 && world.time < limit) {
    for (const player of players) {
      if (world.time >= player.dueAt) {
        world.say(player.id, player.left.shift() ?? '');
        player.dueAt = Infinity;
      }
    }
    const told = world.tick(1);
    for (const event of told) {
      if (event.kind === 'chat.turn') {
        const player = players.find(({ id }) => id === event.developer);
        if (player !== undefined) {
          const isHandedBack = player.isWorking && event.state === 'yours';
          player.isWorking = event.state === 'working';
          if (isHandedBack && player.left.length > 0) {
            player.dueAt = world.time + ReplySeconds;
          }
        }
      } else if (event.kind === 'pr.state' && event.merged) {
        merged += 1;
      }
    }
    for (const { id } of world.prompts()) {
      asked.set(id, asked.get(id) ?? world.time);
      if (world.time - (asked.get(id) ?? 0) >= AnswerSeconds) {
        world.answer(id, 'once');
      }
    }
    events.push(...told);
    onTick(world, told);
  }
  return { events, world };
};
