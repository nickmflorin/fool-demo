import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

import { z } from 'zod';
import { touchedStateDir, touchedStateFileFor } from '@tooling/github/checkouts';
import { readJsonFile } from '@tooling/lib/json-file';

/**
 * Defines what a session's last `Stop` pass reported without holding the turn, and whether the
 * agent has been given the text, at `Stop` in a hold's reason or with a later prompt.
 */
const StopReportSchema = z.object({ reachedAgent: z.boolean(), text: z.string() });

export type StopReport = z.infer<typeof StopReportSchema>;

const stopReportFileFor = (sessionId: string): string =>
  `${touchedStateFileFor(sessionId)}.stop-report`;

const readStopReport = (sessionId: string): null | StopReport =>
  readJsonFile(stopReportFileFor(sessionId), { schema: StopReportSchema }).data ?? null;

/**
 * Records what a session's `Stop` pass reported without holding the turn, in place of the last
 * pass's report, and removes the record where the pass reported nothing.
 *
 * A report whose text the agent has already been given is left as it is, so a finding that stays
 * unresolved across turns reaches the agent once rather than with every prompt.
 *
 * @param {string} sessionId The session id, as the hook payload carries it.
 * @param {StopReport} report The report, and whether the pass itself gave it to the agent.
 *
 * @throws {Error} If the state directory or file cannot be written.
 */
export const recordStopReport = (sessionId: string, report: StopReport): void => {
  const path = stopReportFileFor(sessionId);
  if (report.text === '') {
    rmSync(path, { force: true });
    return;
  }
  const previous = readStopReport(sessionId);
  if (previous?.text === report.text && previous.reachedAgent) {
    return;
  }
  mkdirSync(touchedStateDir(), { recursive: true });
  writeFileSync(path, JSON.stringify(report));
};

/**
 * Returns the report a session's last `Stop` pass left that the agent has not been given, and marks
 * it given.
 *
 * @param {string} sessionId The session id, as the hook payload carries it.
 *
 * @throws {Error} If the state file cannot be written.
 *
 * @returns {null | string} The report's text, or null where none is waiting.
 */
export const takeStopReport = (sessionId: string): null | string => {
  const report = readStopReport(sessionId);
  if (report === null || report.reachedAgent) {
    return null;
  }
  writeFileSync(stopReportFileFor(sessionId), JSON.stringify({ ...report, reachedAgent: true }));
  return report.text;
};

const StopHoldSchema = z.object({ digest: z.string() });

const stopHoldFileFor = (sessionId: string): string =>
  `${touchedStateFileFor(sessionId)}.stop-hold`;

/**
 * Records the reason a session's `Stop` pass held the turn with, and reports whether it repeats the
 * last hold word for word.
 *
 * A hold the agent has already been given in full costs the same context again at every stop while
 * the findings stand, so a repeat is answered in one line by the caller. A pass that holds nothing
 * clears the record, which lets a finding that returns after being resolved be given in full again.
 *
 * @param {string} sessionId The session id, as the hook payload carries it.
 * @param {string | undefined} reason The hold's reason, or undefined where the pass held nothing.
 *
 * @throws {Error} If the state directory or file cannot be written.
 *
 * @returns {boolean} Whether the reason is the same as the last hold's.
 */
export const recordStopHold = (sessionId: string, reason: string | undefined): boolean => {
  const path = stopHoldFileFor(sessionId);
  if (reason === undefined) {
    rmSync(path, { force: true });
    return false;
  }
  const digest = createHash('sha256').update(reason).digest('hex');
  const isRepeat = readJsonFile(path, { schema: StopHoldSchema }).data?.digest === digest;
  if (!isRepeat) {
    mkdirSync(touchedStateDir(), { recursive: true });
    writeFileSync(path, JSON.stringify({ digest }));
  }
  return isRepeat;
};
