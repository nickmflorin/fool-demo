import { existsSync } from 'node:fs';
import { join } from 'node:path';

import type { RecordedHookRun } from './recording.mts';

import { RecordingMarkerPath } from '../config/run-recording.mts';

const ActivityLogHookId = 'activity-log';

/**
 * Defines the variable that marks a demo session, in which the trouble injector may act.
 */
const DemoModeVariable = 'LARDER_DEMO';

/**
 * Defines the hooks whose runs the trouble tap reads: the write gate, the first hook after a
 * write (which runs before the after-write checks) and the check runner.
 */
const TroubleHooks = new Set(['check-runner', 'record-touched-checkout', 'write-scope-reminder']);

/**
 * Checks whether a run is being recorded, as seen from a checkout.
 */
export const isRecording = (checkoutRoot: string): boolean =>
  existsSync(join(checkoutRoot, RecordingMarkerPath));

/**
 * Records what one hook answered while a run is being recorded, and does nothing otherwise.
 *
 * A recording that fails is dropped: no hook's answer waits on it or changes with it.
 */
export const recordHookRun = async (run: RecordedHookRun): Promise<void> => {
  if (run.hook === ActivityLogHookId || !isRecording(run.checkoutRoot)) {
    return;
  }
  try {
    const recording = await import('./recording.mts');
    await recording.recordHookRun(run);
  } catch {
    // The run goes unrecorded.
  }
};

/**
 * Observes one hook's run for the tooling hook runner, which imports this module by the path that
 * `CLAUDE_HOOK_RUN_OBSERVER` names.
 */
export const observeHookRun = async (run: RecordedHookRun): Promise<void> => {
  if (TroubleHooks.has(run.hook)) {
    const recording = isRecording(run.checkoutRoot);
    if (recording || process.env[DemoModeVariable] === '1') {
      try {
        const { recordCodeGeneration } = await import('./recording.mts');
        await recordCodeGeneration(run, recording);
      } catch {
        // The run goes unobserved.
      }
    }
  }
  await recordHookRun(run);
};
