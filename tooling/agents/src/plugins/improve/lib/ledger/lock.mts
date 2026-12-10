import fs from 'node:fs';
import path from 'node:path';

/**
 * Defines the name of the directory in the ledger root whose presence marks the ledger as held by a
 * running command.
 */
export const LedgerLockDirName = '.lock';
/**
 * Defines how long a ledger command waits for another session to release the lock before it fails,
 * in milliseconds.
 */
export const LedgerLockWaitMs = 2000;
/**
 * Defines how old a held lock must be, in milliseconds, before a command takes it over.
 *
 * A process that crashes mid-command leaves its lock directory behind, so a lock past this age is
 * treated as dead rather than waited on.
 */
export const LedgerLockStaleMs = 10_000;
const LockStepMs = 25;

/**
 * Thrown when a ledger command cannot take the lock before its wait runs out.
 */
export class LedgerLockError extends Error {
  public readonly lock: string;

  constructor(lock: string, options?: ErrorOptions) {
    super(
      `the ledger is locked by another session (${lock}); try again, or remove the directory if ` +
        'no improve command is running',
      options,
    );
    this.name = 'LedgerLockError';
    this.lock = lock;
  }
}

/**
 * Defines the timings a caller of {@link withLedgerLock} may set in place of
 * {@link LedgerLockWaitMs} and {@link LedgerLockStaleMs}.
 */
export interface LedgerLockOptions {
  readonly staleMs?: number;
  readonly waitMs?: number;
}

const sleep = (ms: number): void => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
};

const isErrorCode = (error: unknown, code: string): boolean =>
  error instanceof Error && 'code' in error && error.code === code;

const lockAgeMs = (lock: string): null | number => {
  try {
    return Date.now() - fs.statSync(lock).mtimeMs;
  } catch (error) {
    if (isErrorCode(error, 'ENOENT')) {
      return null;
    }
    throw error;
  }
};

const tryTake = (lock: string): boolean => {
  try {
    fs.mkdirSync(lock);
  } catch (error) {
    if (isErrorCode(error, 'EEXIST')) {
      return false;
    }
    throw error;
  }
  return true;
};

const acquire = (
  lock: string,
  { staleMs = LedgerLockStaleMs, waitMs = LedgerLockWaitMs }: LedgerLockOptions,
): void => {
  const deadline = Date.now() + waitMs;
  while (!tryTake(lock)) {
    const age = lockAgeMs(lock);
    if (age !== null && age > staleMs) {
      fs.rmSync(lock, { force: true, recursive: true });
    } else if (Date.now() >= deadline) {
      throw new LedgerLockError(lock);
    } else {
      sleep(LockStepMs);
    }
  }
};

/**
 * Runs a ledger command's body while it holds the ledger's lock, and releases the lock once the
 * body settles.
 *
 * Every ledger command runs inside this lock, so two worktree sessions sharing one ledger cannot
 * lose each other's sightings or take the same slug. The function is async because a body may
 * return a promise, and a lock released before that promise settled would guard nothing.
 *
 * @template T The value the body produces.
 *
 * @param {string} root The ledger root, which holds the lock directory.
 * @param {() => Promise<T> | T} guarded The command body run under the lock.
 * @param {LedgerLockOptions} [options={}] The timings that replace the defaults.
 *
 * @throws {LedgerLockError} If another session still holds the lock once the wait runs out.
 *
 * @returns {Promise<T>} What the body produced.
 */
export const withLedgerLock = async <T,>(
  root: string,
  guarded: () => Promise<T> | T,
  options: LedgerLockOptions = {},
): Promise<T> => {
  const lock = path.join(root, LedgerLockDirName);
  acquire(lock, options);
  try {
    return await guarded();
  } finally {
    fs.rmSync(lock, { force: true, recursive: true });
  }
};
