import type { RunEvent } from '../events.ts';

/**
 * Tells whether a check is the CI of a pull request, as a live run reads it off GitHub, rather than
 * one that ran on a developer's machine.
 */
export const isCiCheck = ({ check }: Extract<RunEvent, { kind: 'check.run' }>): boolean =>
  check === 'ci';
