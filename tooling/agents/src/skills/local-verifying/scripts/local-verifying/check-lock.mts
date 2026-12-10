import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { safeName } from './strings.mts';

/**
 * Defines where the lock files live, and how a held one is judged and waited on.
 */
export interface LockOptions {
  readonly directory: string;
  /**
   * The test of whether the process a lock file names is still running.
   */
  readonly isHolderAlive: (lock: string) => boolean;
  /**
   * The pause before a held lock is tried again, which yields to the event loop while it lasts.
   */
  readonly wait: () => Promise<void>;
}

const isAlreadyHeld = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && error.code === 'EEXIST';

const isAlreadyReleased = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && error.code === 'ENOENT';

/**
 * Answers whether a lock file another process wrote is still held, where a lock released between
 * the failed write and the read of its holder reads as released rather than throwing.
 */
const isStillHeld = (lock: string, isHolderAlive: (lock: string) => boolean): boolean => {
  try {
    return isHolderAlive(lock);
  } catch (error) {
    if (isAlreadyReleased(error)) {
      return false;
    }
    throw error;
  }
};

/**
 * Runs the work while holding a per-check lock file, waiting for any live holder to release it and
 * clearing a lock its holder died holding.
 *
 * Two processes building one library would otherwise both rebuild it, each writing into the `dist`
 * the other is reading. The wait yields to the event loop rather than blocking the process, so
 * builds of other libraries running in the same process carry on while one of them waits.
 *
 * @param {string} id The check the lock is for.
 * @param {() => Promise<T>} work What runs once the lock is held.
 * @param {LockOptions} options Where the lock is written, and how a held one is waited on.
 *
 * @throws {Error} If the lock file cannot be written for any reason but another holder.
 *
 * @returns {Promise<T>} What the work returned; the lock is released whether or not it threw.
 */
export const withLock = async <T,>(
  id: string,
  work: () => Promise<T>,
  { directory, isHolderAlive, wait }: LockOptions,
): Promise<T> => {
  mkdirSync(directory, { recursive: true });
  const lock = join(directory, `${safeName(id)}.lock`);
  for (;;) {
    try {
      writeFileSync(lock, String(process.pid), { flag: 'wx' });
      break;
    } catch (error) {
      if (!isAlreadyHeld(error)) {
        throw error;
      }
    }
    if (isStillHeld(lock, isHolderAlive)) {
      await wait();
    } else {
      rmSync(lock, { force: true });
    }
  }
  try {
    return await work();
  } finally {
    rmSync(lock, { force: true });
  }
};
