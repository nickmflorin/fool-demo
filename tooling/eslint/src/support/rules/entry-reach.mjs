import { posix } from 'node:path';

/**
 * @typedef {{
 *   readonly importerPath: string;
 *   readonly targetPath: string;
 * }} EntryPaths
 */

/**
 * @typedef {{
 *   readonly data: { readonly entry: string };
 *   readonly messageId: 'entryPrivate' | 'entryRun';
 * }} EntryVerdict
 */

const EntryFolderPattern = /^(src\/(?:[^/]+\/)+(?:scripts|validation)\/[^/]+)\//;

const ExecFile = 'exec.mts';

/**
 * @param {string} relativePath The path from the workspace root, with POSIX separators.
 *
 * @returns {string | null} The entry folder's path, or null where the path sits in none.
 */
export const entryFolderOf = relativePath => EntryFolderPattern.exec(relativePath)?.[1] ?? null;

/**
 * Resolves the report an import earns for reaching into an entry folder.
 *
 * An `exec.mts` is reported to every importer, a sibling included, and any other file of an entry
 * folder is reported to every importer outside that folder.
 *
 * @param {EntryPaths} paths The importing file and the imported file, each from the workspace root
 *   with POSIX separators.
 *
 * @returns {EntryVerdict | null} The report, or null where the import is allowed.
 */
export const entryVerdictOf = ({ importerPath, targetPath }) => {
  const entry = entryFolderOf(targetPath);
  if (entry === null) {
    return null;
  }
  if (posix.basename(targetPath) === ExecFile && posix.dirname(targetPath) === entry) {
    return { data: { entry }, messageId: 'entryRun' };
  }
  return entryFolderOf(importerPath) === entry
    ? null
    : { data: { entry }, messageId: 'entryPrivate' };
};
