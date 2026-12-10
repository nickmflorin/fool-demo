import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

import { touchedStateDir, touchedStateFileFor } from '@tooling/github/checkouts';

const retiredNoticeFileFor = (sessionId: string): string =>
  `${touchedStateFileFor(sessionId)}.retired-notice`;

/**
 * Claims the retired-settings notice for a session, true the first time the session asks and false
 * on every later ask.
 *
 * Claude Code runs each hook call as a process of its own, so the record that a session has had
 * the notice is kept on disk rather than in memory.
 */
export const takeRetiredNotice = (sessionId: string): boolean => {
  const path = retiredNoticeFileFor(sessionId);
  if (existsSync(path)) {
    return false;
  }
  mkdirSync(touchedStateDir(), { recursive: true });
  writeFileSync(path, '');
  return true;
};
