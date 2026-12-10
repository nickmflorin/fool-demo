import { hasCode } from '@tooling/lib/errors';

/**
 * Reports whether a process with the given id is running.
 *
 * Signal 0 is refused with `EPERM` where the process exists but belongs to another user, so that
 * refusal counts as alive.
 */
export const isProcessAlive = (processId: number): boolean => {
  try {
    return process.kill(processId, 0);
  } catch (error: unknown) {
    return hasCode(error, 'EPERM');
  }
};
