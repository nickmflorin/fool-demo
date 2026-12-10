import path from 'node:path';

import type { HookHandler } from '../lib/hook-runtime/types.mts';

import { describeCorruptedEntry } from '../lib/hook-runtime/runtime.mts';
import { ledgerExists, locateLedger } from '../lib/ledger/paths.mts';
import { isSessionId } from '../lib/schema/predicates.mts';
import { endSession } from '../lib/session/session.mts';

export const handler: HookHandler = (input, { cwd, now }) => {
  const located = locateLedger(path.resolve(cwd, typeof input.cwd === 'string' ? input.cwd : cwd));
  if (
    !located.ok ||
    !ledgerExists(located.root) ||
    typeof input.session_id !== 'string' ||
    !isSessionId(input.session_id)
  ) {
    return {};
  }
  const ended = endSession(located.root, input.session_id, now);
  return ended.state === 'corrupted'
    ? { stderr: [`${describeCorruptedEntry(ended.entry)}; the session file was kept untouched`] }
    : {};
};
