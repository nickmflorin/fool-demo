import { randomUUID } from 'node:crypto';
import {
  constants,
  copyFileSync,
  existsSync,
  linkSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
} from 'node:fs';
import { join } from 'node:path';

import { DateTime as LuxonDateTime } from 'luxon';
import type { Result } from '@tooling/lib/errors';
import { hasCode } from '@tooling/lib/errors';
import { readText, tryCreateFile, writeAtomically } from '@tooling/lib/files';
import { parseJson } from '@tooling/lib/parse-json';

import type { LedgerUnreadableConfig } from './errors/index.mts';
import type {
  ILedgerStore,
  ItemKey,
  LedgerAcquireRequest,
  LedgerKey,
  LedgerLoadRequest,
  LedgerLock,
  LedgerReleaseRequest,
  LedgerSaveRequest,
  LedgerStoreEnvironment,
  ParsedLedger,
  ReviewLedgerRecord,
  RoundId,
  RoundTextFiles,
  RoundTexts,
  StoredLedger,
} from './types/index.mts';
import type { DateTime } from 'luxon';

import { LedgerLockStaleAfterMs } from '../../../../config/pull-requests/ledger.mts';

import { LatestLedgerSchemaVersion } from './constants.mts';
import { LedgerAvailability } from './enums.mts';
import {
  LedgerBusy,
  LedgerConflict,
  LedgerLockNotHeld,
  LedgerUnreadable,
} from './errors/index.mts';
import { ledgerNameOf } from './key.mts';
import {
  LedgerLockSchema,
  ReviewLedgerRecordSchema,
  StoredSchemaVersionSchema,
} from './schemas.mts';

const LedgersFolder = 'pr-ledgers';

const PullRequestFolderName = /^[1-9]\d*$/;

const QuarantineStampFormat = "yyyyMMdd'T'HHmmssSSS'Z'";

export const isSystemError = (error: unknown): error is Error =>
  error instanceof Error && 'code' in error;

const attempted = <Data,>(run: () => Data): Result<Data, Error> => {
  try {
    return { data: run() };
  } catch (error) {
    if (isSystemError(error)) {
      return { error };
    }
    throw error;
  }
};

const ledgerFileTextOf = (record: ReviewLedgerRecord): string =>
  `${JSON.stringify(record, null, 2)}\n`;

/**
 * Builds the record of a pull request's ledger that holds nothing yet.
 */
export const emptyLedgerRecordOf = ({
  owner,
  pullRequest,
  repository,
}: LedgerKey): ReviewLedgerRecord => ({
  closed: [],
  closedAt: null,
  lastReconciled: null,
  owner,
  pending: [],
  pullRequest,
  quarantinedPath: null,
  repository,
  revision: 0,
  rounds: [],
  schemaVersion: LatestLedgerSchemaVersion,
  writes: [],
});

const parsedLedgerOf = (key: LedgerKey, text: string): Result<ParsedLedger, LedgerUnreadable> => {
  const { data, error } = parseJson(text);
  if (error) {
    return { error: new LedgerUnreadable({ cause: error, key, reason: 'the file is not JSON.' }) };
  }
  const version = StoredSchemaVersionSchema.safeParse(data);
  if (version.success && version.data.schemaVersion > LatestLedgerSchemaVersion) {
    return {
      data: { availability: LedgerAvailability.Newer, schemaVersion: version.data.schemaVersion },
    };
  }
  const parsed = ReviewLedgerRecordSchema.safeParse(data);
  if (!parsed.success) {
    return {
      error: new LedgerUnreadable({ cause: parsed.error, key, reason: parsed.error.message }),
    };
  }
  return { data: { availability: LedgerAvailability.Present, record: parsed.data } };
};

const storedLedgerOf = (parsed: ParsedLedger): StoredLedger => {
  switch (parsed.availability) {
    case LedgerAvailability.Newer:
      return { availability: LedgerAvailability.Newer };
    case LedgerAvailability.Present:
      return { availability: LedgerAvailability.Present, record: parsed.record };
  }
};

class LockPolicy {
  private readonly environment: LedgerStoreEnvironment;

  public constructor(environment: LedgerStoreEnvironment) {
    this.environment = environment;
  }

  private isPastStale(since: DateTime): boolean {
    return this.environment.now().diff(since).toMillis() > LedgerLockStaleAfterMs;
  }

  public create(sessionId: string): LedgerLock {
    return {
      acquiredAt: this.environment.now().toUTC().toISO() ?? '',
      processId: this.environment.processId,
      sessionId,
    };
  }

  public isAbandoned(modifiedAtMs: number): boolean {
    return this.isPastStale(LuxonDateTime.fromMillis(modifiedAtMs, { zone: 'utc' }));
  }

  public isAdoptable(lock: LedgerLock): boolean {
    return (
      this.isPastStale(LuxonDateTime.fromISO(lock.acquiredAt)) ||
      !this.environment.isProcessAlive(lock.processId)
    );
  }
}

interface LockSighting {
  readonly holder: LedgerLock | null;
  readonly isAdoptable: boolean;
}

interface LockAdoption {
  readonly key: LedgerKey;
  readonly lock: LedgerLock;
  readonly lockPath: string;
}

const lockOf = (text: string): LedgerLock | null => {
  const { data, error } = parseJson(text);
  if (error) {
    return null;
  }
  const parsed = LedgerLockSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
};

const newerSchemaRefusalOf = (key: LedgerKey, schemaVersion: number): LedgerUnreadable => {
  const reach = `this checkout reads up to version ${LatestLedgerSchemaVersion}`;
  return new LedgerUnreadable({
    key,
    reason: `it is schema version ${schemaVersion}, and ${reach}; update the checkout's tooling.`,
  });
};

/**
 * Names the files, relative to a ledger's folder, that hold one round's review body and questions.
 */
export const roundTextFilesOf = (round: RoundId): RoundTextFiles => ({
  questionsFile: `bodies/${round}.questions.md`,
  reviewBodyFile: `bodies/${round}.review.md`,
});

interface FileMove {
  readonly from: string;
  readonly to: string;
}

const tryRename = ({ from, to }: FileMove): boolean => {
  try {
    renameSync(from, to);
    return true;
  } catch (error) {
    if (hasCode(error, 'ENOENT')) {
      return false;
    }
    throw error;
  }
};

const isMovedBack = ({ from, to }: FileMove): boolean =>
  attempted(() => tryRename({ from: to, to: from })).data === true;

interface QuarantineFailure extends Pick<LedgerUnreadableConfig, 'key' | 'reason'> {
  readonly cause: Error;
  readonly movedBodies: FileMove | null;
}

const rolledBackFailureOf = ({
  movedBodies,
  reason,
  ...failure
}: QuarantineFailure): LedgerUnreadable => {
  if (movedBodies === null || isMovedBack(movedBodies)) {
    return new LedgerUnreadable({ ...failure, reason });
  }
  return new LedgerUnreadable({
    ...failure,
    reason: `${reason} Its bodies remain at ${movedBodies.to}.`,
  });
};

type LedgerWrite = Omit<LedgerSaveRequest, 'expectedRevision' | 'sessionId'>;

interface DiskLedgerStoreParts {
  readonly dataDirectory: string;
  readonly environment: LedgerStoreEnvironment;
  readonly locks: LockPolicy;
}

const tryLink = ({ from, to }: FileMove): boolean => {
  try {
    linkSync(from, to);
    return true;
  } catch (error) {
    if (hasCode(error, 'EEXIST')) {
      return false;
    }
    throw error;
  }
};

/**
 * Stores each pull request's review ledger, its item bodies, its rounds' review bodies and
 * questions, and its lock as files under a data directory.
 *
 * GitHub's comment-edit routes (REST `PATCH .../issues/comments/:id` and
 * `.../pulls/comments/:id`, and the MCP `update_issue_comment`) name no pull request, so a write
 * naming only a comment id can be matched only by searching the ledgers of its repository. The
 * pull-request folders under one owner and repository are listed for that search by
 * {@link ILedgerStore.keys} and, over a data directory alone, by {@link DiskLedgerStore.keysIn}.
 *
 * A corrupt ledger file is moved aside under the ledger's lock and never deleted, so a person can
 * recover a comment it holds from where it was moved. The ledger file moves before its stored
 * bodies, and a load while another session holds the lock moves nothing.
 */
export class DiskLedgerStore implements ILedgerStore {
  readonly #dataDirectory: string;
  readonly #environment: LedgerStoreEnvironment;
  readonly #locks: LockPolicy;

  private constructor({ dataDirectory, environment, locks }: DiskLedgerStoreParts) {
    this.#dataDirectory = dataDirectory;
    this.#environment = environment;
    this.#locks = locks;
  }

  /**
   * Takes over an adoptable lock for a new holder.
   *
   * A rename of one file succeeds for only one of the processes racing to move it, so two sessions
   * adopting the same lock cannot both take it.
   */
  #adopt({ key, lock, lockPath }: LockAdoption): Result<LedgerLock, LedgerBusy> {
    const movedPath = `${lockPath}.${randomUUID()}.adopting`;
    if (!tryRename({ from: lockPath, to: movedPath })) {
      return this.#busyAt(key, lockPath);
    }
    const moved = this.#sightingOf(movedPath);
    if (moved !== null && !moved.isAdoptable) {
      const isRestored = tryLink({ from: movedPath, to: lockPath });
      rmSync(movedPath, { force: true });
      return isRestored
        ? { error: new LedgerBusy({ holder: moved.holder, key }) }
        : this.#busyAt(key, lockPath);
    }
    const isCreated = tryCreateFile(lockPath, JSON.stringify(lock));
    rmSync(movedPath, { force: true });
    return isCreated ? { data: lock } : this.#busyAt(key, lockPath);
  }

  #bodyPathOf(key: LedgerKey, item: ItemKey): string {
    return join(this.#folderOf(key), 'bodies', `${item}.md`);
  }

  #busyAt(key: LedgerKey, lockPath: string): Result<LedgerLock, LedgerBusy> {
    return { error: new LedgerBusy({ holder: this.#readLock(lockPath), key }) };
  }

  #folderOf({ owner, pullRequest, repository }: LedgerKey): string {
    return join(this.#dataDirectory, LedgersFolder, owner, repository, String(pullRequest));
  }

  #holding(
    request: LedgerLoadRequest,
    run: () => Result<StoredLedger, LedgerUnreadable>,
  ): Result<StoredLedger, LedgerUnreadable> {
    if (this.#readLock(this.#lockPathOf(request.key))?.sessionId === request.sessionId) {
      return run();
    }
    const { error } = this.#tryAcquire(request);
    if (error instanceof LedgerUnreadable) {
      return { error };
    }
    if (error) {
      return {
        error: new LedgerUnreadable({
          cause: error,
          key: request.key,
          reason: 'the file is corrupt, and another session holds its lock.',
        }),
      };
    }
    try {
      return run();
    } finally {
      this.release(request);
    }
  }

  #ledgerPathOf(key: LedgerKey): string {
    return join(this.#folderOf(key), 'ledger.json');
  }

  #loaded(
    key: LedgerKey,
    onCorrupt: () => Result<StoredLedger, LedgerUnreadable>,
  ): Result<StoredLedger, LedgerUnreadable> {
    const text = this.#textOf(key);
    if (text.error) {
      return { error: text.error };
    }
    if (text.data === null) {
      return { data: { availability: LedgerAvailability.Absent } };
    }
    const parsed = parsedLedgerOf(key, text.data);
    if (parsed.error) {
      return onCorrupt();
    }
    return { data: storedLedgerOf(parsed.data) };
  }

  #lockPathOf(key: LedgerKey): string {
    return join(this.#folderOf(key), 'ledger.lock');
  }

  #quarantine(key: LedgerKey): Result<StoredLedger, LedgerUnreadable> {
    const path = this.#ledgerPathOf(key);
    const bodiesPath = join(this.#folderOf(key), 'bodies');
    const stamp = this.#environment.now().toUTC().toFormat(QuarantineStampFormat);
    const stamped = `quarantined-${stamp}`;
    const isTaken = existsSync(`${path}.${stamped}`) || existsSync(`${bodiesPath}.${stamped}`);
    const suffix = isTaken ? `${stamped}-${randomUUID()}` : stamped;
    const quarantinedPath = `${path}.${suffix}`;
    const bodiesMove = { from: bodiesPath, to: `${bodiesPath}.${suffix}` };
    const bodies = attempted(() => tryRename(bodiesMove));
    if (bodies.error) {
      return {
        error: new LedgerUnreadable({
          cause: bodies.error,
          key,
          reason: 'the file is corrupt, and its bodies cannot be moved aside.',
        }),
      };
    }
    const movedBodies = bodies.data ? bodiesMove : null;
    const copied = attempted(() => {
      copyFileSync(path, quarantinedPath, constants.COPYFILE_EXCL);
    });
    if (copied.error) {
      return {
        error: rolledBackFailureOf({
          cause: copied.error,
          key,
          movedBodies,
          reason: 'the file cannot be copied aside.',
        }),
      };
    }
    const marker = { ...emptyLedgerRecordOf(key), quarantinedPath };
    const written = attempted(() => {
      writeAtomically({ path, text: ledgerFileTextOf(marker) });
    });
    if (written.error) {
      return {
        error: rolledBackFailureOf({
          cause: written.error,
          key,
          movedBodies,
          reason: `the file was copied aside to ${quarantinedPath}, and cannot be replaced.`,
        }),
      };
    }
    return { data: { availability: LedgerAvailability.Quarantined, record: marker } };
  }

  #readLock(path: string): LedgerLock | null {
    const text = readText(path);
    return text === null ? null : lockOf(text);
  }

  /**
   * Reads the lock at a path and whether it may be adopted, or `null` where no file is there.
   *
   * An exclusive create and the write of the file's text are separate steps, so a reader can meet a
   * lock file whose text is not yet written.
   */
  #sightingOf(path: string): LockSighting | null {
    const text = readText(path);
    if (text === null) {
      return null;
    }
    const holder = lockOf(text);
    if (holder !== null) {
      return { holder, isAdoptable: this.#locks.isAdoptable(holder) };
    }
    return { holder: null, isAdoptable: this.#locks.isAbandoned(statSync(path).mtimeMs) };
  }

  #textOf(key: LedgerKey): Result<null | string, LedgerUnreadable> {
    try {
      return { data: readText(this.#ledgerPathOf(key)) };
    } catch (error) {
      if (isSystemError(error)) {
        return {
          error: new LedgerUnreadable({ cause: error, key, reason: 'the file cannot be read.' }),
        };
      }
      throw error;
    }
  }

  #tryAcquire(request: LedgerLoadRequest): Result<LedgerLock, LedgerBusy | LedgerUnreadable> {
    try {
      return this.acquire(request);
    } catch (error) {
      if (isSystemError(error)) {
        return {
          error: new LedgerUnreadable({
            cause: error,
            key: request.key,
            reason: 'the file is corrupt, and its lock cannot be taken.',
          }),
        };
      }
      throw error;
    }
  }

  #write({ bodies, key, record, roundTexts }: LedgerWrite): void {
    mkdirSync(join(this.#folderOf(key), 'bodies'), { recursive: true });
    for (const [item, body] of bodies) {
      writeAtomically({ path: this.#bodyPathOf(key, item), text: body });
    }
    for (const [round, { questions, reviewBody }] of roundTexts) {
      const { questionsFile, reviewBodyFile } = roundTextFilesOf(round);
      writeAtomically({ path: join(this.#folderOf(key), reviewBodyFile), text: reviewBody });
      writeAtomically({ path: join(this.#folderOf(key), questionsFile), text: questions });
    }
    writeAtomically({ path: this.#ledgerPathOf(key), text: ledgerFileTextOf(record) });
  }

  public static at(dataDirectory: string, environment: LedgerStoreEnvironment): DiskLedgerStore {
    return new DiskLedgerStore({
      dataDirectory,
      environment,
      locks: new LockPolicy(environment),
    });
  }

  public static keysIn(
    dataDirectory: string,
    { owner, repository }: Omit<LedgerKey, 'pullRequest'>,
  ): LedgerKey[] {
    const repositoryDirectory = join(dataDirectory, LedgersFolder, owner, repository);
    if (!existsSync(repositoryDirectory)) {
      return [];
    }
    return readdirSync(repositoryDirectory, { withFileTypes: true }).flatMap(entry =>
      entry.isDirectory() && PullRequestFolderName.test(entry.name)
        ? [{ owner, pullRequest: Number(entry.name), repository }]
        : [],
    );
  }

  public acquire({ key, sessionId }: LedgerAcquireRequest): Result<LedgerLock, LedgerBusy> {
    mkdirSync(this.#folderOf(key), { recursive: true });
    const lockPath = this.#lockPathOf(key);
    const lock = this.#locks.create(sessionId);
    const lockText = JSON.stringify(lock);
    if (tryCreateFile(lockPath, lockText)) {
      return { data: lock };
    }
    const sighting = this.#sightingOf(lockPath);
    if (sighting === null) {
      return this.#busyAt(key, lockPath);
    }
    if (!sighting.isAdoptable) {
      return { error: new LedgerBusy({ holder: sighting.holder, key }) };
    }
    return this.#adopt({ key, lock, lockPath });
  }

  public keys(repository: Omit<LedgerKey, 'pullRequest'>): LedgerKey[] {
    return DiskLedgerStore.keysIn(this.#dataDirectory, repository);
  }

  public load(request: LedgerLoadRequest): Result<StoredLedger, LedgerUnreadable> {
    return this.#loaded(request.key, () =>
      this.#holding(request, () => this.#loaded(request.key, () => this.#quarantine(request.key))),
    );
  }

  public read(key: LedgerKey): Result<null | ReviewLedgerRecord, LedgerUnreadable> {
    const text = this.#textOf(key);
    if (text.error) {
      return { error: text.error };
    }
    if (text.data === null) {
      return { data: null };
    }
    const { data, error } = parsedLedgerOf(key, text.data);
    if (error) {
      return { error };
    }
    switch (data.availability) {
      case LedgerAvailability.Newer:
        return { error: newerSchemaRefusalOf(key, data.schemaVersion) };
      case LedgerAvailability.Present:
        return { data: data.record };
    }
  }

  public readBody(key: LedgerKey, item: ItemKey): null | string {
    return readText(this.#bodyPathOf(key, item));
  }

  public readRoundTexts(key: LedgerKey, round: RoundId): null | RoundTexts {
    const { questionsFile, reviewBodyFile } = roundTextFilesOf(round);
    const reviewBody = readText(join(this.#folderOf(key), reviewBodyFile));
    const questions = readText(join(this.#folderOf(key), questionsFile));
    return reviewBody === null || questions === null ? null : { questions, reviewBody };
  }

  public release({ key, sessionId }: LedgerReleaseRequest): void {
    const lockPath = this.#lockPathOf(key);
    attempted(() => {
      if (this.#readLock(lockPath)?.sessionId === sessionId) {
        rmSync(lockPath, { force: true });
      }
    });
  }

  public remove(key: LedgerKey): void {
    rmSync(this.#folderOf(key), { force: true, recursive: true });
  }

  public removeBody(key: LedgerKey, item: ItemKey): void {
    attempted(() => {
      rmSync(this.#bodyPathOf(key, item), { force: true });
    });
  }

  public save({
    bodies,
    expectedRevision,
    key,
    record,
    roundTexts,
    sessionId,
  }: LedgerSaveRequest): Result<
    ReviewLedgerRecord,
    LedgerConflict | LedgerLockNotHeld | LedgerUnreadable
  > {
    const holder = this.#readLock(this.#lockPathOf(key));
    if (holder?.sessionId !== sessionId) {
      return { error: new LedgerLockNotHeld({ holder, key, sessionId }) };
    }
    const { data, error } = this.read(key);
    if (error) {
      return { error };
    }
    const storedRevision = data === null ? null : data.revision;
    if (storedRevision !== expectedRevision) {
      return { error: new LedgerConflict({ expectedRevision, key, storedRevision }) };
    }
    const written = attempted(() => {
      this.#write({ bodies, key, record, roundTexts });
    });
    if (written.error) {
      return {
        error: new LedgerUnreadable({
          cause: written.error,
          key,
          reason: 'the ledger cannot be written.',
        }),
      };
    }
    return { data: record };
  }
}

interface MemoryEntry {
  readonly bodies: ReadonlyMap<ItemKey, string>;
  readonly record: ReviewLedgerRecord;
  readonly roundTexts: ReadonlyMap<RoundId, RoundTexts>;
}

/**
 * Holds review ledgers, their item bodies, their rounds' review bodies and questions, and their
 * locks in memory.
 *
 * A load reports a ledger as absent or present only.
 */
export class MemoryLedgerStore implements ILedgerStore {
  readonly #entries = new Map<string, MemoryEntry>();
  readonly #holders = new Map<string, LedgerLock>();
  readonly #locks: LockPolicy;

  private constructor(locks: LockPolicy) {
    this.#locks = locks;
  }

  public static empty(environment: LedgerStoreEnvironment): MemoryLedgerStore {
    return new MemoryLedgerStore(new LockPolicy(environment));
  }

  public acquire({ key, sessionId }: LedgerAcquireRequest): Result<LedgerLock, LedgerBusy> {
    const holder = this.#holders.get(ledgerNameOf(key));
    if (holder !== undefined && !this.#locks.isAdoptable(holder)) {
      return { error: new LedgerBusy({ holder, key }) };
    }
    const lock = this.#locks.create(sessionId);
    this.#holders.set(ledgerNameOf(key), lock);
    return { data: lock };
  }

  public keys({ owner, repository }: Omit<LedgerKey, 'pullRequest'>): LedgerKey[] {
    return [...this.#entries.values()].flatMap(({ record }) =>
      record.owner === owner && record.repository === repository
        ? [{ owner, pullRequest: record.pullRequest, repository }]
        : [],
    );
  }

  public load({ key }: LedgerLoadRequest): {
    readonly data: StoredLedger;
    readonly error?: never;
  } {
    const entry = this.#entries.get(ledgerNameOf(key));
    if (entry === undefined) {
      return { data: { availability: LedgerAvailability.Absent } };
    }
    return { data: { availability: LedgerAvailability.Present, record: entry.record } };
  }

  public read(key: LedgerKey): Result<null | ReviewLedgerRecord, LedgerUnreadable> {
    return { data: this.#entries.get(ledgerNameOf(key))?.record ?? null };
  }

  public readBody(key: LedgerKey, item: ItemKey): null | string {
    return this.#entries.get(ledgerNameOf(key))?.bodies.get(item) ?? null;
  }

  public readRoundTexts(key: LedgerKey, round: RoundId): null | RoundTexts {
    return this.#entries.get(ledgerNameOf(key))?.roundTexts.get(round) ?? null;
  }

  public release({ key, sessionId }: LedgerReleaseRequest): void {
    if (this.#holders.get(ledgerNameOf(key))?.sessionId === sessionId) {
      this.#holders.delete(ledgerNameOf(key));
    }
  }

  public remove(key: LedgerKey): void {
    this.#entries.delete(ledgerNameOf(key));
    this.#holders.delete(ledgerNameOf(key));
  }

  public removeBody(key: LedgerKey, item: ItemKey): void {
    const entry = this.#entries.get(ledgerNameOf(key));
    if (entry === undefined) {
      return;
    }
    const remaining = new Map(entry.bodies);
    remaining.delete(item);
    this.#entries.set(ledgerNameOf(key), { ...entry, bodies: remaining });
  }

  public save({
    bodies,
    expectedRevision,
    key,
    record,
    roundTexts,
    sessionId,
  }: LedgerSaveRequest): Result<
    ReviewLedgerRecord,
    LedgerConflict | LedgerLockNotHeld | LedgerUnreadable
  > {
    const holder = this.#holders.get(ledgerNameOf(key)) ?? null;
    if (holder?.sessionId !== sessionId) {
      return { error: new LedgerLockNotHeld({ holder, key, sessionId }) };
    }
    const entry = this.#entries.get(ledgerNameOf(key));
    const storedRevision = entry === undefined ? null : entry.record.revision;
    if (storedRevision !== expectedRevision) {
      return { error: new LedgerConflict({ expectedRevision, key, storedRevision }) };
    }
    this.#entries.set(ledgerNameOf(key), {
      bodies: new Map([...(entry?.bodies ?? []), ...bodies]),
      record,
      roundTexts: new Map([...(entry?.roundTexts ?? []), ...roundTexts]),
    });
    return { data: record };
  }
}
