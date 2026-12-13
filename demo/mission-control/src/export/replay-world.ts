import type { Prompt, World } from '../../../sim/types.mts';
import type { RunEvent } from '../events.ts';
import type { Recording } from './recording.ts';

import { eventsOf, secondsInto } from './recording.ts';

const EngineEpoch = Date.parse('2026-12-11T14:00:00.000Z');

const Refusal = 'a recording takes no actions';

/**
 * Returns the questions still open once more of a run has played.
 */
const openAfter = (open: readonly Prompt[], events: readonly RunEvent[]): readonly Prompt[] => {
  const answered = new Set(eventsOf(events, 'chat.answered').map(({ id }) => id));
  return [
    ...open,
    ...eventsOf(events, 'chat.question').map(
      ({ developer, id, prompt }): Prompt => ({
        developer,
        id,
        text: prompt,
        would: { developer, do: 'standingOrder', on: false, order: 'fixCi' },
      }),
    ),
  ].filter(({ id }) => !answered.has(id));
};

/**
 * Returns a maker of worlds that play a recorded run through the engine's interface, so a recording
 * is filmed the way an engine run is, its pauses included. Every action is refused, what the
 * developers say is in the recording already, and each event is released as the run's clock passes
 * its time.
 */
export const replayWorld =
  ({ developers, events }: Recording): (() => World) =>
  () => {
    let time = 0;
    let released = 0;
    let open: readonly Prompt[] = [];
    return {
      addDeveloper: () => {
        throw new Error(Refusal);
      },
      answer: () => undefined,
      available: () => ({ actions: [], issues: [], prs: [] }),
      developers,
      get finished(): boolean {
        return released >= events.length;
      },
      prompts: () => [...open],
      queue: () => [],
      removeDeveloper: () => ({ ok: false, reason: Refusal }),
      repo: eventsOf(events, 'run.started').at(0)?.repo ?? null,
      say: () => undefined,
      setMode: () => undefined,
      standingOrders: () => [],
      submit: () => ({ ok: false, reason: Refusal }),
      syncing: false,
      tick: (seconds: number) => {
        time += seconds;
        const rest = events.slice(released);
        const later = rest.findIndex(event => secondsInto(events, event) > time);
        const due = later < 0 ? rest : rest.slice(0, later);
        released += due.length;
        open = openAfter(open, due);
        return due.map(event => ({
          ...event,
          at: new Date(EngineEpoch + secondsInto(events, event) * 1000).toISOString(),
        }));
      },
      get time(): number {
        return time;
      },
    };
  };
