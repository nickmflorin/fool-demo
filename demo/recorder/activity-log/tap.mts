import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { RecordingMarkerPath } from '../config/run-recording.mts';

import type { RecordedHookRun } from './recording.mts';

const ActivityLogHookId = 'activity-log';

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
export const observeHookRun = recordHookRun;
