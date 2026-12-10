import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import type { Hook } from '@tooling/lib/claude-hooks';
import { stringField } from '@tooling/lib/claude-hooks';

import type { SentinelOptions } from '../../../sessions/index.mts';
import type { DocDebtRecordingKey } from '../../ledger.mts';

import { sentinelOptionsOf } from '../../../sessions/index.mts';
import { DocDebtNotifiedSuffix, docDebtRecordingsOf } from '../../ledger.mts';

const notifiedPathOf = ({ sessionId, stateDir }: SentinelOptions): string =>
  join(stateDir, `${sessionId}${DocDebtNotifiedSuffix}`);

const noteFailure = (what: string, error: unknown): void => {
  stdout.warn(`The doc-debt-notice hook could not ${what} its notified keys: ${messageOf(error)}`);
};

/**
 * Reads the keys this session has been told of, empty where the record is missing or unreadable.
 *
 * A record that cannot be read is reported on stderr and treated as empty rather than thrown on,
 * because a broken record has to repeat the notice rather than silence it.
 */
const notifiedKeysOf = (options: SentinelOptions): ReadonlySet<string> => {
  const path = notifiedPathOf(options);
  if (!existsSync(path)) {
    return new Set();
  }
  try {
    return new Set(
      readFileSync(path, 'utf8')
        .split('\n')
        .filter(line => line !== ''),
    );
  } catch (error) {
    noteFailure('read', error);
    return new Set();
  }
};

/**
 * Replaces the record of announced recordings with the recording keys given.
 *
 * A failed write is reported on stderr rather than thrown, because the notice it accompanies has to
 * reach the session whether or not the record could be kept.
 */
const recordNotified = (keys: readonly DocDebtRecordingKey[], options: SentinelOptions): void => {
  const path = notifiedPathOf(options);
  const staged = `${path}.${process.pid}.tmp`;
  try {
    mkdirSync(options.stateDir, { recursive: true });
    writeFileSync(staged, keys.map(key => `${key}\n`).join(''));
    renameSync(staged, path);
  } catch (error) {
    noteFailure('write', error);
  }
};

/**
 * Tells the dispatching session that its doc-debt ledger holds an entry it has not been told of
 * this session, and names the command that reads the ledger.
 *
 * The record of announced keys holds one key per recording, so a declaration a sweep cleared and a
 * later write recorded again is announced again, whether or not the hook ran in between. A
 * compaction resets the record, so the summarized context hears of the debt once more.
 *
 * Claude Code delivers a `SubagentStop` hook's output to the subagent that is stopping and never to
 * the session that dispatched it, so the dispatcher learns of the debt here rather than relying on
 * the agent to copy it into its report.
 */
export const hook: Hook = payload => {
  const agentId = stringField(payload, 'agent_id');
  const sessionId = stringField(payload, 'session_id');
  if ((agentId !== undefined && agentId !== '') || sessionId === undefined || sessionId === '') {
    return null;
  }
  const options = sentinelOptionsOf(payload);
  const recordings = docDebtRecordingsOf(options);
  const entries = [...recordings.values()];
  const keys = [...recordings.keys()];
  const notified = notifiedKeysOf(options);
  const hasNewDebt = keys.some(key => !notified.has(key));
  if (hasNewDebt || notified.size !== keys.length) {
    recordNotified(keys, options);
  }
  if (!hasNewDebt) {
    return null;
  }
  const { size } = new Set(entries.map(entry => entry.repoPath));
  return {
    additionalContext:
      `DOC DEBT: this session's ledger holds ${entries.length} line(s) across ${size} file(s) ` +
      `that code agents left owing prose. Read it with: yarn rules:doc-debt --session ` +
      `${options.sessionId}. Sweep it with /ai-sweeping-doc-debt before any commit.`,
    hookEventName: 'PostToolUse',
  };
};
