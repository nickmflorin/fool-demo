import type { World, WorldOptions } from './types.mts';

/**
 * Builds a world for a scenario and seed. A stub until the engine lands: it compiles against the
 * contract so Mission Control can build its ACTION panel.
 */
export const createWorld = (options: WorldOptions): World => {
  let time = 0;
  return {
    answer: () => undefined,
    available: () => ({ actions: [], issues: [], prs: [] }),
    developers: [],
    finished: false,
    prompts: () => [],
    queue: () => [],
    setMode: () => undefined,
    standingOrders: () => [],
    submit: () => ({ ok: false, reason: `the ${options.scenario} engine is not built yet` }),
    tick: seconds => {
      time += seconds;
      return [];
    },
    get time() {
      return time;
    },
  };
};
