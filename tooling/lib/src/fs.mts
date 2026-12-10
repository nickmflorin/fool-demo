import { existsSync, readdirSync, realpathSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';

import type { PathContainment } from './types.mts';
import type { Dirent } from 'node:fs';

/**
 * Reports whether a directory holds an entry matching a predicate, at any depth.
 *
 * @param {string} directory The directory to walk; one that does not exist holds nothing.
 * @param {(entry: Dirent) => boolean} predicate The test each entry below it is put to.
 *
 * @returns {boolean} True where any entry below the directory passes the predicate.
 */
export const holdsEntry = (directory: string, predicate: (entry: Dirent) => boolean): boolean =>
  existsSync(directory) &&
  readdirSync(directory, { recursive: true, withFileTypes: true }).some(predicate);

/**
 * Lists the files below a directory, at any depth.
 *
 * @param {string} directory The directory to walk; one that does not exist holds nothing.
 *
 * @returns {string[]} Each file's path, joined onto the directory as it was given.
 */
export const filesUnder = (directory: string): string[] =>
  existsSync(directory)
    ? readdirSync(directory, { recursive: true, withFileTypes: true }).flatMap(entry =>
        entry.isFile() ? [join(entry.parentPath, entry.name)] : [],
      )
    : [];

/**
 * Builds the path of a binary a checkout's own `node_modules` links.
 *
 * @param {string} root The checkout whose `node_modules` holds the binary.
 * @param {string} name The executable's file name under `node_modules/.bin`.
 *
 * @returns {string} The absolute path of the executable, whether or not it exists.
 */
export const resolveLocalBinary = (root: string, name: string): string =>
  join(root, 'node_modules', '.bin', name);

/**
 * Resolves a path to the one the filesystem holds it under, following every symlink.
 *
 * @param {string} path The path to resolve; one that does not exist is made absolute alone.
 *
 * @returns {string} The absolute path.
 */
export const realPathOf = (path: string): string =>
  existsSync(path) ? realpathSync(path) : resolve(path);

/**
 * Reports whether a path lies below a directory, the directory itself excluded.
 *
 * @param {PathContainment} containment The two paths, both written in the same absolute form.
 *
 * @returns {boolean} True where the path lies below the directory.
 */
export const isPathUnder = ({ directory, path }: PathContainment): boolean =>
  path.startsWith(`${directory}${sep}`);

/**
 * Rewrites a path with `/` between its segments, whatever separator the platform uses.
 */
export const toPosixPath = (path: string): string => path.split(sep).join('/');
