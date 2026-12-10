import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Runs a callback against a fresh temporary directory, and removes the directory once it returns.
 *
 * The directory is handed over by its real path, because macOS reports the temporary root through
 * the `/var` symlink while git reports the `/private/var` it resolves to, and a caller comparing
 * the two would otherwise see two directories.
 *
 * @param {string} prefix The start of the directory's name, before a hyphen and a random suffix.
 * @param {(directory: string) => T} run
 *   The work to do in the directory, which has to finish before it returns: a promise it hands back
 *   is still pending when the directory is removed, so a promise-returning callback takes
 *   {@link withAsyncScratchDir} instead.
 *
 * @returns {T} The callback's result.
 */
export const withScratchDir = <T,>(prefix: string, run: (directory: string) => T): T => {
  const directory = mkdtempSync(join(realpathSync(tmpdir()), `${prefix}-`));
  try {
    return run(directory);
  } finally {
    rmSync(directory, { force: true, recursive: true });
  }
};

/**
 * Runs a promise-returning callback against a fresh temporary directory, given by its real path,
 * and removes the directory once the promise settles.
 *
 * {@link withScratchDir} returns its callback's result without awaiting it, so a promise-returning
 * callback there would have its directory removed while still pending.
 */
export const withAsyncScratchDir = async <T,>(
  prefix: string,
  run: (directory: string) => Promise<T>,
): Promise<T> => {
  const directory = mkdtempSync(join(realpathSync(tmpdir()), `${prefix}-`));
  try {
    return await run(directory);
  } finally {
    rmSync(directory, { force: true, recursive: true });
  }
};
