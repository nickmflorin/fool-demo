import { z } from 'zod';
import type { Hook } from '@tooling/lib/claude-hooks';
import { AdditionalContextLimit } from '@tooling/lib/claude-hooks';

import { takeStopReport } from '../../stop-report.mts';

const PayloadSchema = z.object({ session_id: z.string() });

const Preface =
  'check-runner: the last Stop pass reported what follows without holding the turn. It is a ' +
  'report, not a request: resolve a finding only where its file is part of the work this prompt ' +
  'asks for, and leave a local file of the main checkout to a session running there.';

const Truncated = '\n\n(The report is cut here: it ran past what a hook may hand over.)';

/**
 * Cuts a report to the room {@link AdditionalContextLimit} leaves beside the preface.
 *
 * Claude Code replaces added context past that limit with a short preview, so a longer report is
 * cut here instead, where the cut can say so.
 */
const fitted = (report: string): string => {
  const room = AdditionalContextLimit - Preface.length - '\n\n'.length;
  return report.length > room ? `${report.slice(0, room - Truncated.length)}${Truncated}` : report;
};

/**
 * Answers a `UserPromptSubmit` with the context a prompt carries to the agent: what the session's
 * last `Stop` pass reported without holding the turn, where the agent has not been given it.
 */
export const hook: Hook = payload => {
  const parsed = PayloadSchema.safeParse(payload);
  if (!parsed.success) {
    return null;
  }
  const report = takeStopReport(parsed.data.session_id);
  if (report === null) {
    return null;
  }
  return {
    additionalContext: `${Preface}\n\n${fitted(report)}`,
    hookEventName: 'UserPromptSubmit',
  };
};
