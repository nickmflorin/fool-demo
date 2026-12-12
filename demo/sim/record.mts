import type { SimEvent } from './events.mts';
import type { Pace, PauseTrigger } from './types.mts';

import { createWorld } from './world.mts';

export const TickSeconds = 1;

/**
 * Defines the longest run a recording plays before it stops, finished or not.
 */
export const MaxRunSeconds = 4 * 60 * 60;

export interface Recording {
  events: SimEvent[];
  finished: boolean;
  seconds: number;
}

/**
 * Plays an autonomous run to its end and returns every event it emitted.
 */
export const recordRun = (options: {
  pace?: Partial<Pace>;
  pausePoints?: readonly PauseTrigger[];
  scenario: 'single' | 'team';
  seed: number;
}): Recording => {
  const world = createWorld({ ...options, mode: 'autonomous' });
  const events: SimEvent[] = [];
  while (!world.finished && world.time < MaxRunSeconds) {
    events.push(...world.tick(TickSeconds));
  }
  events.push(...world.tick(0));
  return { events, finished: world.finished, seconds: world.time };
};

export const toJsonl = (events: readonly SimEvent[]): string =>
  events.map(event => JSON.stringify(event)).join('\n') + '\n';
