import type { LiveWorld } from '../../live/world.mts';

import { createWorld } from '../../sim/world.mts';

/**
 * Builds a world with a live one's interface that the simulated engine plays, so a spec opens no
 * port and waits for no clock.
 */
export const scriptedLiveWorld = (problem: null | string = null): LiveWorld =>
  Object.assign(createWorld({ mode: 'manual', scenario: 'conversation', seed: 7 }), {
    problem,
    stop: () => Promise.resolve(),
    usage: {},
  });
