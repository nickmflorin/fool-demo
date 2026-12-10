import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { errorCodeOf } from '@larder/node-lib/errors';
import { hookStateDir, sessionSegment, stringField } from '@tooling/lib/claude-hooks';

/**
 * Defines where and under what name a payload's sentinels are kept.
 */
export interface SentinelOptions {
  /**
   * The suffix a read sentinel carries, naming the agent whose context the read landed in.
   *
   * A subagent's calls carry its parent's session id plus its own agent id, and the rule text it
   * reads reaches only its own context, so its read releases only its own writes.
   */
  readonly readSuffix: `${string}${typeof ReadSentinelSuffix}`;
  /**
   * The session id reduced to one path segment.
   */
  readonly sessionId: string;
  readonly stateDir: string;
}

/**
 * Defines the suffix that tells a read sentinel from a named one in the same directory.
 *
 * No rule stem ends in it, so a read sentinel cannot collide with another kind.
 */
export const ReadSentinelSuffix = '.read';

/**
 * Defines the suffix that tells a carded sentinel from a read one in the same directory.
 *
 * A carded sentinel records a rule whose card reached the context, whether by a read of the card
 * file, by the card text a denial carried, or by a preloaded bundle.
 */
export const CardedSentinelSuffix = '.carded';

/**
 * Defines the suffix of the sentinel that marks an agent's preloaded bundle as already read.
 */
export const BundleReleasedSentinelSuffix = '.bundle-released';

const readSuffixOf = (agentId: string | undefined): SentinelOptions['readSuffix'] =>
  agentId === undefined ? ReadSentinelSuffix : `.${sessionSegment(agentId)}${ReadSentinelSuffix}`;

/**
 * Derives the segment that names a context in its sentinel paths, which is empty for the main
 * thread.
 */
export const contextSegmentOf = ({ readSuffix }: Pick<SentinelOptions, 'readSuffix'>): string =>
  readSuffix.slice(0, -ReadSentinelSuffix.length);

/**
 * Resolves the session, the agent and the state directory a payload's sentinels are kept in.
 */
export const sentinelOptionsOf = (payload: unknown): SentinelOptions => ({
  readSuffix: readSuffixOf(stringField(payload, 'agent_id')),
  sessionId: sessionSegment(stringField(payload, 'session_id') ?? 'nosession'),
  stateDir: hookStateDir(
    'claude-write-scope-reminders',
    process.env.WRITE_SCOPE_REMINDER_STATE_DIR,
  ),
});

/**
 * Resolves the directory the change-scope and review-scope hooks keep their claims in.
 *
 * The two hooks must share one claim directory, and a single definition means renaming it cannot
 * split their namespaces.
 */
export const changeScopeStateDir = (): string =>
  hookStateDir('claude-change-scope', process.env.CHANGE_SCOPE_STATE_DIR);

const sentinelPath = (key: string, { sessionId, stateDir }: ClaimOnceOptions): string =>
  join(stateDir, `${sessionSegment(sessionId ?? 'nosession')}-${sessionSegment(key)}`);

/**
 * Defines whose claim {@link claimOnce} records, and where.
 */
export interface ClaimOnceOptions {
  /**
   * The session id, as the hook payload carries it.
   */
  readonly sessionId: string | undefined;
  /**
   * The directory the claim's sentinel is written in, which the calling hook chooses.
   */
  readonly stateDir: string;
}

/**
 * Records that a key fired for a session, and answers whether it had already.
 *
 * @param {string} key The row that fired.
 * @param {ClaimOnceOptions} options The session the claim belongs to, and its state directory.
 *
 * @returns {boolean} Whether this is the first time the key fired for the session.
 */
export const claimOnce = (key: string, options: ClaimOnceOptions): boolean => {
  mkdirSync(options.stateDir, { recursive: true });
  try {
    writeFileSync(sentinelPath(key, options), '', { flag: 'wx' });
  } catch (error) {
    if (errorCodeOf(error) === 'EEXIST') {
      return false;
    }
    throw error;
  }
  return true;
};

/**
 * Reports whether a key has fired for a session, leaving the claim as it is.
 *
 * @param {string} key The row to look up.
 * @param {ClaimOnceOptions} options The session the claim belongs to, and its state directory.
 */
export const hasClaim = (key: string, options: ClaimOnceOptions): boolean =>
  existsSync(sentinelPath(key, options));

/**
 * Withdraws a key's claim for a session, so the key fires again.
 *
 * @param {string} key The row whose claim is withdrawn.
 * @param {ClaimOnceOptions} options The session the claim belongs to, and its state directory.
 */
export const releaseClaim = (key: string, options: ClaimOnceOptions): void => {
  rmSync(sentinelPath(key, options), { force: true });
};
