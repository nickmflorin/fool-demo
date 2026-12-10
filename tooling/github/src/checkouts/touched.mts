import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { hookStateDir, sessionSegment } from '@tooling/lib/claude-hooks';

import { checkoutRootOf, checkoutsWithin } from './roots.mts';

/**
 * Returns the directory the per-session touched-checkout records live in.
 *
 * The variable `TOUCHED_CHECKOUTS_STATE_DIR` overrides the tmpdir default so tests do not share
 * state with real sessions, the same override contract the parity and rule reminders use for their
 * sentinels.
 *
 * @returns {string} The state directory path.
 */
export const touchedStateDir = (): string =>
  hookStateDir('claude-touched-checkouts', process.env.TOUCHED_CHECKOUTS_STATE_DIR);

/**
 * Returns the state file recording the checkouts one session touched, which the session's other
 * records sit beside under suffixes of their own.
 *
 * @param {string} sessionId The session id, as the hook payload carries it.
 *
 * @returns {string} The absolute state-file path.
 */
export const touchedStateFileFor = (sessionId: string): string =>
  join(touchedStateDir(), sessionSegment(sessionId));

/**
 * Returns every checkout root recorded for a session, in first-touched order.
 *
 * @param {string} sessionId The session id, as the hook payload carries it.
 *
 * @returns {string[]} The recorded roots; empty when the session has none.
 */
export const readTouchedCheckouts = (sessionId: string): string[] => {
  const path = touchedStateFileFor(sessionId);
  if (!existsSync(path)) {
    return [];
  }
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter(line => line !== '');
};

/**
 * Records that a session touched a checkout, once per checkout per session.
 *
 * Filesystem failures propagate: the callers are fail-open hooks that already own the decision to
 * swallow them, and a library that swallows too would hide every defect twice.
 *
 * @param {string} sessionId The session id, as the hook payload carries it.
 * @param {string} checkoutRoot The absolute checkout root to record.
 *
 * @throws {Error} If the state directory or file cannot be written.
 */
export const recordTouchedCheckout = (sessionId: string, checkoutRoot: string): void => {
  if (readTouchedCheckouts(sessionId).includes(checkoutRoot)) {
    return;
  }
  mkdirSync(touchedStateDir(), { recursive: true });
  appendFileSync(touchedStateFileFor(sessionId), `${checkoutRoot}\n`);
};

/**
 * Returns the state file recording one session's written files, beside the checkout record.
 *
 * @param {string} sessionId The session id, as the hook payload carries it.
 *
 * @returns {string} The absolute state-file path.
 */
const filesStateFileFor = (sessionId: string): string => `${touchedStateFileFor(sessionId)}.files`;

/**
 * Returns every file recorded as written by a session, in first-written order.
 *
 * @param {string} sessionId The session id, as the hook payload carries it.
 *
 * @returns {string[]} The recorded absolute paths; empty when the session has none.
 */
export const readTouchedFiles = (sessionId: string): string[] => {
  const path = filesStateFileFor(sessionId);
  if (!existsSync(path)) {
    return [];
  }
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter(line => line !== '');
};

/**
 * Records that a session wrote a file, once per file per session.
 *
 * The record is what lets the `Stop` sweep confine itself to the session's own edits: a checkout's
 * working tree also holds whatever a developer left dirty in an editor and whatever another tool
 * left untracked, and none of that is the session's to rewrite. Filesystem failures propagate for
 * the reason {@link recordTouchedCheckout} gives.
 *
 * @param {string} sessionId The session id, as the hook payload carries it.
 * @param {string} file The absolute path to record, spelled through the checkout's real path.
 *
 * @throws {Error} If the state directory or file cannot be written.
 */
export const recordTouchedFile = (sessionId: string, file: string): void => {
  if (readTouchedFiles(sessionId).includes(file)) {
    return;
  }
  mkdirSync(touchedStateDir(), { recursive: true });
  appendFileSync(filesStateFileFor(sessionId), `${file}\n`);
};

/**
 * Returns the files the ledger recorded as written by a payload's session, or none where it names
 * no session or the state cannot be read.
 *
 * An empty set means nothing is swept, which is the fail-safe direction: a sweep that cannot tell
 * what the session wrote must not rewrite what it did not.
 *
 * @param {Record<string, unknown>} payload The hook payload, as parsed from stdin.
 *
 * @returns {Set<string>} The recorded absolute paths; empty where there are none or the read fails.
 */
export const touchedFilesOf = (payload: Record<string, unknown>): Set<string> => {
  if (typeof payload.session_id !== 'string') {
    return new Set();
  }
  try {
    return new Set(readTouchedFiles(payload.session_id));
  } catch {
    return new Set();
  }
};

/**
 * Returns the checkouts the ledger recorded for a payload's session, or none where it names no
 * session or the state cannot be read.
 *
 * The read is absorbed here rather than propagated as {@link readTouchedCheckouts} does, because
 * the ledger is one signal of two and every caller is a fail-open Stop hook: an unreadable state
 * file costs its checkouts their place, never the turn.
 *
 * @param {Record<string, unknown>} payload The hook payload, as parsed from stdin.
 *
 * @returns {string[]} The recorded roots; empty where there are none or the read failed.
 */
const recordedCheckoutsOf = (payload: Record<string, unknown>): string[] => {
  if (typeof payload.session_id !== 'string') {
    return [];
  }
  try {
    return readTouchedCheckouts(payload.session_id);
  } catch {
    return [];
  }
};

/**
 * Gathers the checkouts a hook payload names: the one its `cwd` sits in, then every one the
 * touched-checkout ledger recorded for its session.
 *
 * The `cwd` covers a worktree the session entered or changed into, and the ledger covers one it
 * never entered, editing by absolute path. The roots come back as the payload and the ledger spell
 * them, neither resolved nor confined to any one clone, which {@link checkoutsWithin} does
 * separately. Keeping the two apart is what lets a caller settle for itself whether its own launch
 * checkout is a candidate, which the Stop hooks answer differently.
 *
 * @param {Record<string, unknown>} payload The hook payload, as parsed from stdin.
 *
 * @returns {string[]} The candidate roots, the `cwd`'s first; empty where the payload names none.
 */
export const checkoutsNamedBy = (payload: Record<string, unknown>): string[] => {
  const cwdRoot = typeof payload.cwd === 'string' ? checkoutRootOf(payload.cwd) : null;
  return [...(cwdRoot === null ? [] : [cwdRoot]), ...recordedCheckoutsOf(payload)];
};

/**
 * Gathers the checkouts a Stop hook sweeps, deduplicated through realpath and confined to checkouts
 * of the launch checkout's clone.
 *
 * The launch checkout is a fallback rather than a candidate: it is swept only when neither the
 * payload's `cwd` nor the ledger names a checkout of this clone, so a hook invoked as it always was
 * behaves as it always did, and a session that moved into a worktree is not blocked on files being
 * hand-edited in the checkout it left.
 *
 * @param {Record<string, unknown>} payload The hook payload, as parsed from stdin.
 * @param {string} launchRoot The checkout the hook was launched from.
 *
 * @returns {string[]} The absolute checkout roots to sweep, the `cwd`'s first; never empty.
 */
export const rootsToCheck = (payload: Record<string, unknown>, launchRoot: string): string[] => {
  const roots = checkoutsWithin(checkoutsNamedBy(payload), launchRoot);
  return roots.length === 0 ? [launchRoot] : roots;
};
