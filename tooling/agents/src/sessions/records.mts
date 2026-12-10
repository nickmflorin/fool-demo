/* The session ledger: which checkout and branch each live Claude session is working in, so one
   session can be routed to rather than found by asking all of them. The record-session hook writes,
   re-stamps and ends an entry, and `@tooling/agents`' sessions command reads them back.

   The ledger lives in the OS temp directory, one file per session id, so every checkout on the
   machine sees the same set: a worktree cannot read another checkout's files. It carries no phase
   or task description, since nothing gives a hook either and a field a hook cannot fill reads as
   authoritative while holding a guess. The files a session touched are joined from
   `@tooling/github/checkouts/touched`. */
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { z } from 'zod';
import { stdout } from '@larder/node-lib/output/stdout';
import { Checkout } from '@tooling/github/checkouts';
import { hookStateDir, sessionSegment } from '@tooling/lib/claude-hooks';
import { UnreadableFileError } from '@tooling/lib/errors';
import { readJsonFile } from '@tooling/lib/json-file';

/**
 * Defines how long an entry may go un-stamped before it reads as stale rather than live.
 */
export const StaleAfterMs = 30 * 60 * 1000;

/**
 * Defines how long an entry may go untouched, measured from its `endedAt` or else its `lastSeenAt`,
 * before a fresh session start prunes it.
 */
export const PruneAfterMs = 7 * 24 * 60 * 60 * 1000;

const SessionEntrySchema = z.object({
  branch: z.string().nullable(),
  endedAt: z.string().optional(),
  issue: z.string().nullable(),
  lastSeenAt: z.string(),
  sessionId: z.string(),
  startedAt: z.string(),
  worktreePath: z.string(),
});

/**
 * Defines one session's registration, as the hook last stamped it.
 */
export type SessionEntry = z.infer<typeof SessionEntrySchema>;

/**
 * Defines where an entry stands now, which is a reading of the entry rather than anything it
 * records.
 *
 * The `orphaned` status is the one worth acting on: the checkout the session was working in is
 * gone, so the session is still running against a directory that no longer exists.
 */
export type SessionStatus = 'ended' | 'live' | 'orphaned' | 'stale';

/**
 * Defines an entry with the status its timestamps and its checkout imply.
 */
export interface SessionView extends SessionEntry {
  readonly status: SessionStatus;
}

const stateDir = (): string =>
  hookStateDir('claude-session-ledger', process.env.SESSION_LEDGER_STATE_DIR);

const entryFileFor = (sessionId: string): string =>
  join(stateDir(), `${sessionSegment(sessionId)}.json`);

const noteFailure = (context: string, error: unknown): void => {
  stdout.warn(`The sessions script: ${context} — ${String(error)}`);
};

const readEntry = (path: string): null | SessionEntry => {
  const entry = readJsonFile(path, { schema: SessionEntrySchema });
  if (entry.error instanceof UnreadableFileError) {
    noteFailure(`the entry at ${path} could not be read`, entry.error.cause);
  }
  return entry.data ?? null;
};

/**
 * Resolves the issue number a branch names, or `null` where it names none.
 *
 * The convention the function reads is the one the repository's branches follow (a type prefix, the
 * issue number, then a slug), so `feat/2167-session-log` yields `2167`. A branch without an issue
 * number is not a defect; plenty of work has no issue, and the column is left empty.
 *
 * @param {null | string} branch The branch name, or `null`.
 *
 * @returns {null | string} The issue number, or `null`.
 */
export const issueOf = (branch: null | string): null | string =>
  branch === null ? null : (/^(?:[a-z]+\/)?(\d+)-/.exec(branch)?.at(1) ?? null);

/**
 * Reads one entry, or null where the file is absent or does not parse.
 *
 * @param {string} sessionId The session id, as the hook payload carries it.
 */
export const readSession = (sessionId: string): null | SessionEntry =>
  readEntry(entryFileFor(sessionId));

/**
 * Registers a session, or re-stamps the one already registered under that id.
 *
 * A compaction, a `--resume` and a `--continue` keep the session id, so each arrives here as an
 * upsert rather than as a second session: `startedAt` survives from the first registration, only
 * `lastSeenAt`, the checkout and the branch move, and a session reopened after it was marked ended
 * reads live again.
 *
 * @param {string} sessionId The session id, as the hook payload carries it.
 * @param {string} worktreePath The checkout the session is working in now.
 * @param {null | string} [branch] The branch, read from the checkout when omitted.
 *
 * @throws {Error} If the state directory or the entry file cannot be written.
 *
 * @returns {SessionEntry} The entry as written.
 */
export const recordSession = (
  sessionId: string,
  worktreePath: string,
  branch?: null | string,
): SessionEntry => {
  const existing = readSession(sessionId);
  const now = new Date().toISOString();
  const resolved =
    branch === undefined ? (Checkout.containing(worktreePath)?.branch ?? null) : branch;
  const entry: SessionEntry = {
    branch: resolved,
    issue: issueOf(resolved),
    lastSeenAt: now,
    sessionId,
    startedAt: existing?.startedAt ?? now,
    worktreePath,
  };
  mkdirSync(stateDir(), { recursive: true });
  writeFileSync(entryFileFor(sessionId), JSON.stringify(entry), 'utf8');
  return entry;
};

/**
 * Marks a session ended, leaving the entry in place so a reader can still see where it was.
 *
 * @param {string} sessionId The session id, as the hook payload carries it.
 */
export const endSession = (sessionId: string): void => {
  const existing = readSession(sessionId);
  if (existing === null) {
    return;
  }
  const ended: SessionEntry = { ...existing, endedAt: new Date().toISOString() };
  try {
    writeFileSync(entryFileFor(sessionId), JSON.stringify(ended), 'utf8');
  } catch (error) {
    noteFailure(`the entry for ${sessionId} could not be marked ended`, error);
  }
};

/**
 * Resolves the status an entry reads as, given the checkout it names and when it was last stamped.
 *
 * @param {SessionEntry} entry The entry to judge.
 * @param {number} [now] The instant to measure against, in milliseconds.
 *
 * @returns {SessionStatus}
 *   `ended` when the session closed, `orphaned` when its checkout is gone, `stale` when nothing has
 *   stamped it recently, and `live` otherwise.
 */
export const statusOf = (entry: SessionEntry, now: number = Date.now()): SessionStatus => {
  if (entry.endedAt !== undefined) {
    return 'ended';
  }
  if (!existsSync(entry.worktreePath)) {
    return 'orphaned';
  }
  return now - Date.parse(entry.lastSeenAt) > StaleAfterMs ? 'stale' : 'live';
};

/**
 * Lists every registered session, newest first, each carrying the status its entry implies.
 *
 * @returns {SessionView[]} The entries; empty when the ledger holds none or cannot be read.
 */
export const readSessions = (): SessionView[] => {
  const directory = stateDir();
  if (!existsSync(directory)) {
    return [];
  }
  const entries = readdirSync(directory)
    .filter(file => file.endsWith('.json'))
    .flatMap(file => readEntry(join(directory, file)) ?? []);
  return entries
    .map(entry => ({ ...entry, status: statusOf(entry) }))
    .sort((left, right) => right.lastSeenAt.localeCompare(left.lastSeenAt));
};

/**
 * Builds the check of which session, if any, is working inside the worktree at a path.
 *
 * A stale session counts: it has only gone quiet, and removing the directory under a session that
 * resumes is the harm a worktree removal guards against. An ended or orphaned one does not, since
 * nothing is working there any more.
 *
 * @param {readonly SessionView[]} sessions The session ledger, read once by the caller.
 *
 * @returns {(path: string) => null | string}
 *   A function from a worktree path to the occupying session's description, or null when none is.
 */
export const worktreeOccupantOf =
  (sessions: readonly SessionView[]) =>
  (path: string): null | string => {
    const target = resolve(path);
    const occupant = sessions.find(
      session =>
        (session.status === 'live' || session.status === 'stale') &&
        (resolve(session.worktreePath) === target ||
          resolve(session.worktreePath).startsWith(`${target}/`)),
    );
    return occupant === undefined ? null : `${occupant.sessionId} (${occupant.status})`;
  };

/**
 * Removes entries nothing has touched for longer than {@link PruneAfterMs}.
 *
 * An entry outlives its session the moment that session exits, and is stamped again only if a
 * resume reopens the same id; without a prune the ledger grows for the life of the machine.
 *
 * The age is measured from `endedAt` where the session closed cleanly and from `lastSeenAt` where
 * it did not. Only a session that exits through the harness receives a `SessionEnd`, so one that
 * was killed, crashed or lost its terminal never records an `endedAt`, and an entry retired only on
 * that field would keep exactly the sessions that ended worst, forever.
 *
 * @returns {number} How many entries were removed.
 */
export const pruneSessions = (): number => {
  const directory = stateDir();
  if (!existsSync(directory)) {
    return 0;
  }
  const cutoff = Date.now() - PruneAfterMs;
  let removed = 0;
  for (const view of readSessions()) {
    if (Date.parse(view.endedAt ?? view.lastSeenAt) < cutoff) {
      rmSync(entryFileFor(view.sessionId), { force: true });
      removed += 1;
    }
  }
  return removed;
};
