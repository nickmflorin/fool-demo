import { setTimeout as wait } from 'node:timers/promises';

import type { LiveSource, LiveWorld } from './live.ts';

import { createWorld } from '../../../sim/world.mts';
import { fakeLines } from '../control/fake.ts';

/**
 * Defines the seed the stand-in's agents work from.
 */
const StandInSeed = 7;

/**
 * Builds a world that answers as live agents would and starts none: the simulated engine plays them
 * in real time.
 */
export const standInWorld = (): LiveWorld =>
  Object.assign(createWorld({ mode: 'manual', scenario: 'conversation', seed: StandInSeed }), {
    problem: null,
    stop: () => Promise.resolve(),
  });

/**
 * Builds a source of live agents that touches no repository and starts no session: its board is put
 * back on a timer, as the built-in stand-in for Seed and Reset is.
 */
export const createStandInSource = (): LiveSource => ({
  openWorld: () => Promise.resolve(standInWorld()),
  prepareBoard: async (onLine, signal) => {
    const scripts = {
      reset: fakeLines('reset', true, true),
      seed: fakeLines('seed', false, true),
    };
    for (const [command, lines] of Object.entries(scripts)) {
      let passed = 0;
      for (const { at, line } of lines) {
        await wait((at - passed) * 1000);
        signal.throwIfAborted();
        passed = at;
        if (line.kind === 'step') {
          onLine({ ...line, id: `${command}-${line.id}` });
        }
      }
    }
    onLine({
      detail: '10 issues, 0 pull requests',
      id: 'ready',
      kind: 'step',
      label: 'Ready',
      state: 'done',
    });
  },
  repository: () => null,
});
