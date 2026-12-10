import { createHash } from 'node:crypto';
import {
  appendFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { DateTime } from 'luxon';
import { z } from 'zod';
import { errorCodeOf } from '@larder/node-lib/errors';
import type { Result } from '@tooling/lib/errors';

import type {
  ProcessControl,
  RuleDiffAliasOptions,
  RuleDiffClaimOptions,
  RuleDiffDequeueOptions,
  RuleDiffKeyParts,
  RuleDiffQueueOptions,
  RuleDiffRun,
  RuleDiffSupersedeOptions,
  RuleDiffVerdictsOptions,
  StoredRuleDiffVerdict,
} from './types.mts';

import {
  RuleDiffBackgroundStarts,
  RuleDiffClaimSlackMs,
  RuleDiffTimeoutMs,
} from '../../../config/checks.mts';

import { QueuedSuffix, RuleDiffCacheFolder } from './constants.mts';
import { QueueSchema } from './schemas.mts';
import { RuleDiffClaimHeldError, StoredRuleDiffVerdictSchema } from './types.mts';

const DigestLength = 32;

const StartsFile = 'starts.log';

const CapNoticeFile = 'cap-notice.log';

const KeySeparator = '\u0000';

const RunningSuffix = '.running';

const RunSchema = z.object({ ownsGroup: z.boolean(), pid: z.number(), startedAt: z.string() });

const DeferredAliasSchema = z.object({ from: z.string() });

const NodeProcessControl: ProcessControl = {
  isAlive: pid => {
    try {
      process.kill(pid, 0);
    } catch (error: unknown) {
      if (errorCodeOf(error) === 'ESRCH') {
        return false;
      }
      if (errorCodeOf(error) === 'EPERM') {
        return true;
      }
      throw error;
    }
    return true;
  },
  killGroup: pid => {
    try {
      process.kill(-pid, 'SIGKILL');
    } catch (error: unknown) {
      if (errorCodeOf(error) === 'EPERM') {
        return false;
      }
      if (errorCodeOf(error) !== 'ESRCH') {
        throw error;
      }
    }
    return true;
  },
};

const digestOf = (text: string): string =>
  createHash('sha256').update(text).digest('hex').slice(0, DigestLength);

const readText = (file: string): null | string => {
  try {
    return readFileSync(file, 'utf8');
  } catch (error: unknown) {
    if (errorCodeOf(error) === 'ENOENT') {
      return null;
    }
    throw error;
  }
};

const parseJson = (text: null | string): unknown => {
  if (text === null) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch (error: unknown) {
    /* istanbul ignore else -- JSON.parse of a string throws only a SyntaxError, so the other path
       is unreachable by construction. */
    if (error instanceof SyntaxError) {
      return null;
    }
    /* istanbul ignore next -- JSON.parse of a string throws a SyntaxError and nothing else, so this
       rethrow is unreachable by construction; it stays for as long as the catch narrows to it. */
    throw error;
  }
};

/**
 * Stores the per-file verdicts of the after-the-write rule-diff pass, and the `.running` claims a
 * background worker holds while it judges a key. It also counts the background starts within the
 * window that {@link RuleDiffBackgroundStarts} caps, and holds the notice that the cap was reached,
 * which is given once per window. It also holds a deferred alias intent per key, naming the key
 * whose verdict the key is to take: reading a key resolves its intent once the named verdict
 * exists, and writing a verdict clears the intent filed under its key.
 *
 * A claim is live only while its age is within its bound plus a slack and its recorded pid is
 * alive: the bound is the worker lifetime for a claim that owns its process group and the model
 * timeout otherwise, and a start time that cannot be parsed makes the claim stale. The age bound
 * exists because the operating system can recycle a recorded pid and a holder killed from outside,
 * such as a hook the harness times out, leaves its claim behind, so a pid check alone could kill an
 * unrelated process group.
 *
 * It also holds each background worker's `.queued` list of the keys the worker has yet to settle,
 * which ages out as a claim that owns its group does, because a recycled pid or a worker killed
 * from outside leaves a queue behind as it leaves a claim.
 *
 * A claim records whether its run leads its own process group, and only such a run is killed as a
 * group when a later edit of the same path supersedes it, and then only where no other live claim
 * shares its process id and no live queue of that process holds another key: a synchronous Stop or
 * commit run claims with its hook's pid, which leads no group of its own, so killing that group
 * would kill the hook.
 */
export class RuleDiffVerdicts {
  readonly #clock: () => number;
  readonly #home: string;
  readonly #processes: ProcessControl;

  private constructor(home: string, processes: ProcessControl, clock: () => number) {
    this.#clock = clock;
    this.#home = home;
    this.#processes = processes;
  }

  #aliasFile(key: string): string {
    return join(this.#home, `${key}.alias`);
  }

  #cancel(key: string, pid: number): null | string {
    const sharesGroup = this.#runningFileNames()
      .map(name => name.slice(0, -RunningSuffix.length))
      .some(other => other !== key && this.runningFor(other)?.pid === pid);
    if (sharesGroup || this.#queuesAnotherKey(key, pid)) {
      return null;
    }
    const killed = this.#processes.killGroup(pid);
    this.release(key);
    this.#dropQueue(pid);
    return killed ? key : null;
  }

  #createRunningFile({ key, ownsGroup, pid, startedAt }: RuleDiffClaimOptions): boolean {
    try {
      writeFileSync(this.#runningFile(key), JSON.stringify({ ownsGroup, pid, startedAt }), {
        flag: 'wx',
      });
    } catch (error: unknown) {
      if (errorCodeOf(error) === 'EEXIST') {
        return false;
      }
      throw error;
    }
    return true;
  }

  #dropQueue(pid: number): void {
    rmSync(this.#queuedFile(pid), { force: true });
  }

  #isLive({ ownsGroup, pid, startedAt }: RuleDiffRun): boolean {
    const started = DateTime.fromISO(startedAt, { zone: 'utc' });
    const boundMs = ownsGroup ? RuleDiffBackgroundStarts.workerLifetimeMs : RuleDiffTimeoutMs;
    return (
      started.isValid &&
      this.#clock() - started.toMillis() <= boundMs + RuleDiffClaimSlackMs &&
      this.#processes.isAlive(pid)
    );
  }

  #queuedFile(pid: number): string {
    return join(this.#home, `${pid}${QueuedSuffix}`);
  }

  #queueOf(pid: number): null | z.infer<typeof QueueSchema> {
    const parsed = QueueSchema.safeParse(parseJson(readText(this.#queuedFile(pid))));
    return parsed.success ? parsed.data : null;
  }

  #queuesAnotherKey(key: string, pid: number): boolean {
    const queue = this.#queueOf(pid);
    return (
      queue !== null &&
      this.#isLive({ ownsGroup: true, pid, startedAt: queue.startedAt }) &&
      queue.keys.some(queued => queued !== key)
    );
  }

  #recordedStarts(): number[] {
    return (readText(join(this.#home, StartsFile)) ?? '')
      .split('\n')
      .flatMap(line => (line === '' ? [] : [Number(line)]));
  }

  #resolveDeferredAlias(key: string): null | StoredRuleDiffVerdict {
    const deferred = DeferredAliasSchema.safeParse(parseJson(readText(this.#aliasFile(key))));
    if (!deferred.success) {
      return null;
    }
    const stored = this.#storedAt(deferred.data.from);
    if (stored === null) {
      return null;
    }
    const aliased = { ...stored, key };
    this.write(aliased);
    return aliased;
  }

  #runningFile(key: string): string {
    return join(this.#home, `${key}${RunningSuffix}`);
  }

  #runningFileNames(): string[] {
    try {
      return readdirSync(this.#home).filter(name => name.endsWith(RunningSuffix));
    } catch (error: unknown) {
      if (errorCodeOf(error) === 'ENOENT') {
        return [];
      }
      throw error;
    }
  }

  #storedAt(key: string): null | StoredRuleDiffVerdict {
    const parsed = StoredRuleDiffVerdictSchema.safeParse(
      parseJson(readText(this.#verdictFile(key))),
    );
    return parsed.success ? parsed.data : null;
  }

  #verdictFile(key: string): string {
    return join(this.#home, `${key}.json`);
  }

  #writeAtomically(target: string, text: string): void {
    const temporary = `${target}.${process.pid}.tmp`;
    writeFileSync(temporary, text);
    renameSync(temporary, target);
  }

  public static at({ clock, processes, root }: RuleDiffVerdictsOptions): RuleDiffVerdicts {
    return new RuleDiffVerdicts(
      join(root, RuleDiffCacheFolder),
      processes ?? NodeProcessControl,
      clock,
    );
  }

  public static keyOf({ blob, configDigest, headBlob, path }: RuleDiffKeyParts): string {
    return digestOf([path, blob, headBlob, configDigest].join(KeySeparator));
  }

  public admitsBackgroundStart(now: number): boolean {
    const windowStart = now - RuleDiffBackgroundStarts.windowMs;
    const recent = this.#recordedStarts().filter(at => at > windowStart);
    return recent.length < RuleDiffBackgroundStarts.limit;
  }

  public alias({ from, to }: RuleDiffAliasOptions): boolean {
    const stored = this.read(from);
    if (stored === null) {
      return false;
    }
    this.write({ ...stored, key: to });
    return true;
  }

  public claim(options: RuleDiffClaimOptions): Result<'claimed', RuleDiffClaimHeldError> {
    mkdirSync(this.#home, { recursive: true });
    if (this.#createRunningFile(options)) {
      return { data: 'claimed' };
    }
    if (this.runningFor(options.key) === null) {
      this.release(options.key);
      /* istanbul ignore else -- the retry fails only where another process re-takes the claim
         between the release and the retry, which a single-process spec cannot interleave. */
      if (this.#createRunningFile(options)) {
        return { data: 'claimed' };
      }
    }
    const { pid } = this.runningFor(options.key) ??
      /* istanbul ignore next -- reachable only on the lost race above, where the winner has not yet
         written its claim, which a single-process spec cannot produce. */
      { pid: 0 };
    return { error: new RuleDiffClaimHeldError({ key: options.key, pid }) };
  }

  public claimCapNotice(now: number): boolean {
    mkdirSync(this.#home, { recursive: true });
    const file = join(this.#home, CapNoticeFile);
    const noticedAt = Number(readText(file) ?? Number.NEGATIVE_INFINITY);
    if (noticedAt > now - RuleDiffBackgroundStarts.windowMs) {
      return false;
    }
    this.#writeAtomically(file, String(now));
    return true;
  }

  public deferAlias(options: RuleDiffAliasOptions): void {
    if (this.read(options.to) !== null || this.alias(options)) {
      return;
    }
    mkdirSync(this.#home, { recursive: true });
    this.#writeAtomically(this.#aliasFile(options.to), JSON.stringify({ from: options.from }));
  }

  /**
   * Removes a settled key from the list its run queued, so that the key no longer protects the
   * run's process group, and deletes the list once its last key is removed.
   */
  public dequeue({ key, pid }: RuleDiffDequeueOptions): void {
    const queue = this.#queueOf(pid);
    if (queue === null) {
      return;
    }
    const keys = queue.keys.filter(queued => queued !== key);
    if (keys.length === 0) {
      this.#dropQueue(pid);
      return;
    }
    this.#writeAtomically(this.#queuedFile(pid), JSON.stringify({ ...queue, keys }));
  }

  /**
   * Records, under the run's pid, the keys the run has yet to settle, replacing any list that pid
   * recorded before.
   *
   * To a run whose edit supersedes one of these keys, a live list that still holds another key
   * means the run's process group must not be killed.
   */
  public queue({ keys, pid, startedAt }: RuleDiffQueueOptions): void {
    mkdirSync(this.#home, { recursive: true });
    this.#writeAtomically(this.#queuedFile(pid), JSON.stringify({ keys, startedAt }));
  }

  public read(key: string): null | StoredRuleDiffVerdict {
    return this.#storedAt(key) ?? this.#resolveDeferredAlias(key);
  }

  public recordBackgroundStart(now: number): void {
    mkdirSync(this.#home, { recursive: true });
    const file = join(this.#home, StartsFile);
    const recorded = this.#recordedStarts();
    const windowStart = now - RuleDiffBackgroundStarts.windowMs;
    const recent = recorded.filter(at => at > windowStart);
    if (recent.length < recorded.length) {
      this.#writeAtomically(file, recent.map(at => `${at}\n`).join(''));
    }
    appendFileSync(file, `${now}\n`);
  }

  public release(key: string): void {
    rmSync(this.#runningFile(key), { force: true });
  }

  /**
   * Deletes every claim that a process recorded, and the process's queue.
   */
  public releaseClaimsOf(pid: number): void {
    for (const name of this.#runningFileNames()) {
      const file = join(this.#home, name);
      const parsed = RunSchema.safeParse(parseJson(readText(file)));
      if (parsed.success && parsed.data.pid === pid) {
        rmSync(file, { force: true });
      }
    }
    this.#dropQueue(pid);
  }

  public runningFor(key: string): null | RuleDiffRun {
    const parsed = RunSchema.safeParse(parseJson(readText(this.#runningFile(key))));
    return parsed.success && this.#isLive(parsed.data) ? parsed.data : null;
  }

  /**
   * Records a key as the latest for its path and cancels the run of the key it replaces, unless
   * another live claim shares that run's process id or a live queue of that process holds another
   * key.
   *
   * @param {RuleDiffSupersedeOptions} options The key to record and the path it belongs to.
   *
   * @returns {null | string}
   *   The cancelled key, or null where no run was cancelled, another live claim shares its process
   *   id, the process still queues another key, or the kill did not count.
   */
  public supersede({ key, path }: RuleDiffSupersedeOptions): null | string {
    mkdirSync(this.#home, { recursive: true });
    const pointer = join(this.#home, `${digestOf(path)}.pointer`);
    const previous = readText(pointer);
    const run = previous === null || previous === key ? null : this.runningFor(previous);
    const cancelled =
      previous !== null && run?.ownsGroup === true ? this.#cancel(previous, run.pid) : null;
    this.#writeAtomically(pointer, key);
    return cancelled;
  }

  public write(stored: StoredRuleDiffVerdict): void {
    mkdirSync(this.#home, { recursive: true });
    this.#writeAtomically(this.#verdictFile(stored.key), JSON.stringify(stored));
    rmSync(this.#aliasFile(stored.key), { force: true });
  }
}
