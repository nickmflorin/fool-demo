import type { World } from '../../../sim/types.mts';
import type { RunEvent } from '../events.ts';

import { loadLog } from '../player.ts';

import { withPausePoints } from './pause-points.ts';

const EngineEpoch = Date.parse('2026-12-11T14:00:00.000Z');

const Refusal = 'a recording takes no actions';

/**
 * Returns a maker of worlds that play a recorded log through the engine's interface, so a recording
 * is filmed the way an engine run is, its pauses included. Every action is refused, and each event
 * is released as the run's clock passes its time.
 */
export const replayWorld = (file: string): (() => World) => {
  const events = withPausePoints(loadLog(file));
  const first = Date.parse(events[0]?.at ?? new Date(EngineEpoch).toISOString());

  const secondsOf = (event: RunEvent): number => (Date.parse(event.at) - first) / 1000;
  return () => {
    let time = 0;
    let released = 0;
    return {
      addDeveloper: () => {
        throw new Error(Refusal);
      },
      answer: () => undefined,
      available: () => ({ actions: [], issues: [], prs: [] }),
      developers: [],
      get finished(): boolean {
        return released >= events.length;
      },
      prompts: () => [],
      queue: () => [],
      removeDeveloper: () => ({ ok: false, reason: Refusal }),
      repo:
        events.flatMap(event => (event.kind === 'run.started' ? [event.repo] : [])).at(0) ?? null,
      say: () => undefined,
      setMode: () => undefined,
      standingOrders: () => [],
      submit: () => ({ ok: false, reason: Refusal }),
      syncing: false,
      tick: (seconds: number) => {
        time += seconds;
        const due = events.slice(released).filter(event => secondsOf(event) <= time);
        released += due.length;
        return due.map(event => ({
          ...event,
          at: new Date(EngineEpoch + secondsOf(event) * 1000).toISOString(),
        }));
      },
      get time(): number {
        return time;
      },
    };
  };
};
