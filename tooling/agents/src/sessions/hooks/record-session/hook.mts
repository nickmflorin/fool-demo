import { z } from 'zod';
import { checkoutRootOf } from '@tooling/github/checkouts';
import type { Hook } from '@tooling/lib/claude-hooks';

import { endSession, pruneSessions, recordSession } from '../../records.mts';

const PayloadSchema = z.object({
  cwd: z.string(),
  hook_event_name: z.enum(['SessionEnd', 'SessionStart', 'Stop']),
  session_id: z.string(),
  source: z.string().optional(),
});

/**
 * Records one session event in the ledger `records.mts` describes, so a session can be routed to by
 * the branch it is working on.
 *
 * A name makes a session addressable, but cannot say which checkout it is in now or whether that
 * checkout still exists. Claude Code sets the constraints the three events answer to:
 *
 * 1. A compaction, a `--resume` and a `--continue` keep the session id, while a `/clear` and an
 *    interactive `/resume` start under another id, so `SessionStart` registers as an upsert keyed
 *    on the id.
 * 2. The checkout and branch go stale the moment a session enters a worktree, so `Stop` re-reads
 *    them as a heartbeat.
 * 3. After a `/clear` or a `/resume` nothing stamps the old id again, so `SessionEnd` marks the
 *    entry ended whatever its reason, and it spawns nothing because every `SessionEnd` hook on the
 *    machine shares a 1.5 second budget.
 */
export const hook: Hook = payload => {
  const parsed = PayloadSchema.safeParse(payload);
  if (!parsed.success) {
    return null;
  }
  const { cwd, hook_event_name: event, session_id: sessionId } = parsed.data;
  if (event === 'SessionEnd') {
    endSession(sessionId);
    return null;
  }
  const checkoutRoot = checkoutRootOf(cwd);
  if (checkoutRoot === null) {
    return null;
  }
  recordSession(sessionId, checkoutRoot);
  if (event === 'SessionStart' && parsed.data.source === 'startup') {
    pruneSessions();
  }
  return null;
};
