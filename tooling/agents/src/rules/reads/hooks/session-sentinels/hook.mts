import { existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

import type { Hook } from '@tooling/lib/claude-hooks';
import { stringField } from '@tooling/lib/claude-hooks';
import { OverrideKind, Overrides } from '@tooling/monorepo/config/settings';
import { RuleStem } from '@tooling/monorepo/model';

import { DocDebtLedgerSuffix, DocDebtNotifiedSuffix } from '../../../../doc-debt/ledger.mts';
import { BundleReleasedSentinelSuffix } from '../../../../sessions/index.mts';
import { resolveStateDir } from '../../../../settings/index.mts';
import {
  AdvisedSentinelSuffix,
  AgentAdvisedSentinelSuffix,
  CardedSentinelSuffix,
  PendingCardSentinelSuffix,
  ReadSentinelSuffix,
  ruleStemOfSentinelSegment,
} from '../../../index.mts';
import { ContextPathSuffixes } from '../../context-paths.mts';
import { ShellWriteClaimPrefix } from '../../shell-writes.mts';

const DocDebtName = DocDebtLedgerSuffix.slice(1);

const DocDebtNotifiedName = DocDebtNotifiedSuffix.slice(1);

/**
 * Reports whether a session's file is the doc-debt ledger, which a compaction keeps in every mode:
 * it records work owed rather than a rule read, and the prose it points at is still owed once the
 * context is empty.
 *
 * The name is matched whole rather than by suffix, because a rule stem is free text and one ending
 * in `-doc-debt` would otherwise keep its sentinel too.
 */
const isDocDebtFile = (name: string): boolean => name === DocDebtName;

const isContextPathLog = (name: string): boolean =>
  Object.values(ContextPathSuffixes).some(suffix => name.endsWith(suffix));

/**
 * Defines the hook whose sentinels name library rules, which the compaction note lists back.
 */
const WriteScopeHook = 'write-scope-reminder.mts';

/**
 * Defines the session-start sources that empty the context, and so invalidate every reminder.
 */
export const ResettingSources = ['compact', 'clear'] as const;

/**
 * Defines how old a sentinel may be before a fresh session start prunes it, in milliseconds.
 *
 * A sentinel outlives its session once that session ends, and only `--resume` or `--continue`
 * reopens the same id; a week is long enough that a resumed session still finds its own.
 */
export const SentinelMaxAgeMs = 7 * 24 * 60 * 60 * 1000;

/**
 * Defines what one hook's state directory gave up for a session.
 */
export interface ClearedSentinels {
  readonly hook: string;
  readonly names: readonly string[];
}

const sentinelDirectories = (env: NodeJS.ProcessEnv): { dir: string; hook: string }[] =>
  Overrides.filter(
    entry => entry.kind === OverrideKind.Path && entry.resetsOnCompaction === true,
  ).map(entry => ({ dir: resolveStateDir(entry, env), hook: entry.hook }));

/**
 * Defines how a clearing is run beyond the session it clears.
 */
export interface ClearSentinelsOptions {
  /**
   * The environment the state directories are resolved from.
   *
   * @default process.env
   */
  readonly env?: NodeJS.ProcessEnv;
  /**
   * The write-scope compaction mode, where `reset` clears the read sentinels with the rest and any
   * other value keeps them.
   */
  readonly mode: string;
}

/**
 * Removes a session's sentinels from every reminder directory, keeping the write-scope hook's
 * per-context records where the machine asked for them to survive a compaction.
 *
 * @param {string} session The session segment whose sentinels are cleared, as the runner makes it.
 * @param {ClearSentinelsOptions} options The compaction mode and the environment to resolve from.
 *
 * @returns {ClearedSentinels[]}
 *   What each hook's directory gave up, keyed by hook; the names are the sentinel suffixes with the
 *   session prefix removed.
 */
export const clearSessionSentinels = (
  session: string,
  { env = process.env, mode }: ClearSentinelsOptions,
): ClearedSentinels[] => {
  const prefix = `${session}-`;
  return sentinelDirectories(env).map(({ dir, hook }) => {
    if (!existsSync(dir)) {
      return { hook, names: [] };
    }
    const names = readdirSync(dir)
      .filter(name => name.startsWith(prefix))
      .map(name => name.slice(prefix.length))
      .filter(
        name =>
          !isDocDebtFile(name) &&
          (hook !== WriteScopeHook ||
            mode === 'reset' ||
            !(
              name.endsWith(ReadSentinelSuffix) ||
              name.endsWith(CardedSentinelSuffix) ||
              name.endsWith(BundleReleasedSentinelSuffix) ||
              name.endsWith(AdvisedSentinelSuffix) ||
              name.endsWith(AgentAdvisedSentinelSuffix) ||
              isContextPathLog(name)
            )),
      );
    for (const name of names) {
      rmSync(join(dir, `${prefix}${name}`), { force: true });
    }
    return { hook, names };
  });
};

/**
 * Removes every sentinel older than {@link SentinelMaxAgeMs} from every reminder directory.
 *
 * @param {number} [now] The moment to measure age from.
 * @param {NodeJS.ProcessEnv} [env] The environment the state directories are resolved from.
 *
 * @returns {number} How many sentinels were pruned.
 */
export const pruneStaleSentinels = (
  now: number = Date.now(),
  env: NodeJS.ProcessEnv = process.env,
): number =>
  sentinelDirectories(env).reduce((pruned, { dir }) => {
    if (!existsSync(dir)) {
      return pruned;
    }
    const stale = readdirSync(dir).filter(
      name => statSync(join(dir, name)).mtimeMs < now - SentinelMaxAgeMs,
    );
    for (const name of stale) {
      rmSync(join(dir, name), { force: true });
    }
    return pruned + stale.length;
  }, 0);

/**
 * Recovers the library paths of the write-only rules a cleared set of sentinels had named.
 *
 * Read and carded sentinels are left out of the note because it names what was handed over, and a
 * rule read or carded is already among them. The record of announced doc-debt keys, a context's
 * path logs and the claims on shell-written files are left out too, because they name no rule.
 *
 * @param {readonly ClearedSentinels[]} cleared What {@link clearSessionSentinels} returned.
 *
 * @returns {string[]} The repository-relative library paths, in the order the sentinels listed.
 */
export const writeScopePaths = (cleared: readonly ClearedSentinels[]): string[] =>
  cleared
    .filter(entry => entry.hook === WriteScopeHook)
    .flatMap(entry =>
      entry.names
        .filter(
          name =>
            !isDocDebtFile(name) &&
            name !== DocDebtNotifiedName &&
            !name.endsWith(ReadSentinelSuffix) &&
            !name.endsWith(CardedSentinelSuffix) &&
            !name.endsWith(PendingCardSentinelSuffix) &&
            !name.endsWith(BundleReleasedSentinelSuffix) &&
            !name.endsWith(AdvisedSentinelSuffix) &&
            !name.endsWith(AgentAdvisedSentinelSuffix) &&
            !name.startsWith(ShellWriteClaimPrefix) &&
            !isContextPathLog(name),
        )
        .map(name => RuleStem.of(ruleStemOfSentinelSegment(name)).paths.library),
    );

/**
 * Composes the note injected after a compaction, naming the write-only rules no longer in context.
 *
 * @param {string} source The session-start source, which decides the verb.
 * @param {readonly string[]} paths The library paths, as {@link writeScopePaths} recovers them.
 *
 * @returns {string} The context to inject.
 */
export const reminderFor = (source: string, paths: readonly string[]): string =>
  [
    `WRITE SCOPE: the context was ${source === 'clear' ? 'cleared' : 'compacted'}, so the ` +
      `${paths.length} write-only rule(s) handed to you earlier in this session are no longer in ` +
      `context. The next write to a matching file holds on each one it governs that was never ` +
      `read in this session, and names again each one whose construct its text does not carry. ` +
      `They were:`,
    ...paths.map(path => `- ${path}`),
  ].join('\n');

/**
 * Answers a `SessionStart` by naming the write-only rules a compaction took out of context,
 * clearing the session's reminder sentinels on the way, and by nothing where there is nothing to
 * name.
 *
 * A compaction empties the context a once-per-session reminder landed in while the reminder's
 * sentinel stays, so without the clearing the next matching write would get nothing.
 */
export const hook: Hook = (payload, context) => {
  const source = stringField(payload, 'source');
  if (source === 'startup') {
    pruneStaleSentinels();
    return null;
  }
  if (source === undefined || !ResettingSources.some(resetting => resetting === source)) {
    return null;
  }
  const sessionId = stringField(payload, 'session_id');
  if (sessionId === undefined || sessionId === '') {
    return null;
  }
  const paths = writeScopePaths(clearSessionSentinels(context.session, { mode: context.mode }));
  if (paths.length === 0) {
    return null;
  }
  return { additionalContext: reminderFor(source, paths), hookEventName: 'SessionStart' };
};
