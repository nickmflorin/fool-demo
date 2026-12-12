import type { World } from '../../../sim/index.mts';
import type { RunEvent } from '../events.ts';

import { loadLog } from '../player.ts';

const EngineEpoch = Date.parse('2026-12-11T14:00:00.000Z');

/**
 * A world that plays a recorded log back through the engine's interface, so a recording can be exported the way an
 * engine run is: every action refused, its events released as the run's clock passes their time.
 */
export const replayWorld = (file: string): (() => World) => {
  const events: RunEvent[] = loadLog(file);
  const first = Date.parse(events[0]?.at ?? new Date(EngineEpoch).toISOString());
  return () => {
    let time = 0;
    let next = 0;
    const world = {
      answer: () => undefined,
      available: () => ({ actions: [], issues: [], prs: [] }),
      developers: [],
      get finished(): boolean {
        return next >= events.length;
      },
      prompts: () => [],
      queue: () => [],
      setMode: () => undefined,
      standingOrders: () => [],
      submit: () => ({ ok: false as const, reason: 'a recording takes no actions' }),
      tick: (seconds: number) => {
        time += seconds;
        const out: RunEvent[] = [];
        while (next < events.length && (Date.parse(events[next]!.at) - first) / 1000 <= time) {
          const event = events[next]!;
          next += 1;
          out.push({ ...event, at: new Date(EngineEpoch + Date.parse(event.at) - first).toISOString() });
        }
        return out;
      },
      get time(): number {
        return time;
      },
    };
    return world as unknown as World;
  };
};
