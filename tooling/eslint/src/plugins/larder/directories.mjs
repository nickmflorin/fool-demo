import { dirname } from 'node:path';

/**
 * Finds the nearest directory, the one given or an ancestor of it, that satisfies the predicate.
 *
 * @param {string} directory The directory to start from.
 * @param {(directory: string) => boolean} predicate The test applied to each directory, upward.
 *
 * @returns {null | string} The nearest directory satisfying the predicate, or null where none does.
 */
export const closestDirectoryWhere = (directory, predicate) => {
  if (predicate(directory)) {
    return directory;
  }
  const parent = dirname(directory);
  return parent === directory ? null : closestDirectoryWhere(parent, predicate);
};
