import { setTimeout as wait } from 'node:timers/promises';

import type { LiveSource } from './live.ts';
import type { PlanLine } from '../control/contract.ts';

import { openStandIn } from '../../../live/stand-in.mts';
import { fakeLines } from '../control/fake.ts';

/**
 * Defines the board a rehearsal opens on: what a run before it would have left.
 */
const EarlierRun = {
  closes: { issues: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], pullRequests: [11, 12, 13] },
  deletesBranches: [],
  discardsCommits: [],
  kind: 'plan',
} as const satisfies PlanLine;

const ClosingStep = {
  id: 'close-pull-requests',
  kind: 'step',
  label: 'Close the pull requests of the earlier run',
} as const;

/**
 * Builds a source of live agents that touches no repository and starts no session. Both developers
 * play a recorded one over a temporary simulated GitHub, and the board is put back on a timer, as
 * the built-in stand-in for Seed and Reset does it.
 */
export const createStandInSource = (): LiveSource => ({
  isRehearsal: true,
  openWorld: () => openStandIn(),
  prepareBoard: async (onLine, signal) => {
    onLine(EarlierRun);
    onLine({ ...ClosingStep, state: 'started' });
    await wait(900);
    signal.throwIfAborted();
    onLine({
      ...ClosingStep,
      detail: `${EarlierRun.closes.pullRequests.length} closed`,
      state: 'done',
    });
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
