import { setTimeout as wait } from 'node:timers/promises';

import type { LiveSource } from './live.ts';

import { openStandIn } from '../../../live/stand-in.mts';
import { fakeLines } from '../control/fake.ts';

/**
 * Builds a source of live agents that touches no repository and starts no session. Both developers
 * play a recorded one over a temporary simulated GitHub, and the board is put back on a timer, as
 * the built-in stand-in for Seed and Reset does it.
 */
export const createStandInSource = (): LiveSource => ({
  isRehearsal: true,
  openWorld: () => openStandIn(),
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
