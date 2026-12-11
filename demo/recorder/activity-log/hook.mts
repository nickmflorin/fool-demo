import type { Hook } from '@tooling/lib/claude-hooks';

import { isRecording } from './tap.mts';

/**
 * Appends the payload's activity record while a run is being recorded.
 *
 * The models load only once a recording is found, so a session nothing records pays for one file
 * check per event. A record that cannot be written is dropped, since the hook answers nothing.
 */
export const hook: Hook = async (payload, { checkoutRoot }) => {
  if (isRecording(checkoutRoot)) {
    try {
      const { recordActivity, recordShellCodeGeneration } = await import('./recording.mts');
      recordActivity(payload, checkoutRoot);
      await recordShellCodeGeneration(payload, checkoutRoot);
    } catch {
      // The event goes unrecorded.
    }
  }
  return null;
};
