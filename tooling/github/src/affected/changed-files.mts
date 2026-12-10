import { CommandError, git, gitOrNull, linesOf } from '../git/runner.mts';

import { RepoRoot } from './graph.mts';
import { inertFilesBetween } from './inert-changes.mts';

/**
 * Lists the files changed since the merge base with `base`, or `null` when the clone does not hold
 * `base`: a shallow fetch, a force-pushed base, or a first push.
 *
 * Rename detection is off: with it on, a file moved between workspaces reports only its
 * destination, so the workspace it left is never selected, and on the `changes` job's blobless
 * clone it is the one part of the diff that fetches file contents.
 */
export const changedFiles = (base: string): null | string[] => {
  if (gitOrNull(['rev-parse', '--verify', '--quiet', base], { cwd: RepoRoot }) === null) {
    return null;
  }
  return linesOf(git(['diff', '--no-renames', '--name-only', `${base}...HEAD`], { cwd: RepoRoot }));
};

/**
 * Resolves which of the changed files reach only the workspace owning them, measured from the merge
 * base with `base`.
 *
 * The set is empty where the clone holds no merge base, and where the changes cannot be classified,
 * which `print` reports as a `::warning::` line.
 */
export const ownerOnlyFilesOf = (
  base: string,
  files: readonly string[],
  print: (line: string) => void,
): ReadonlySet<string> => {
  const mergeBase = gitOrNull(['merge-base', base, 'HEAD'], { cwd: RepoRoot })?.trim();
  if (mergeBase === undefined) {
    return new Set();
  }
  try {
    return inertFilesBetween(files, { base: mergeBase, cwd: RepoRoot, head: 'HEAD' });
  } catch (error) {
    if (error instanceof CommandError) {
      print(`::warning::comment-only changes could not be classified: ${error.message}`);
      return new Set();
    }
    throw error;
  }
};
