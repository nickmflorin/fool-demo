import { copyFileSync, existsSync, mkdtempSync, rmSync, statSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { hashObject } from './files.mts';
import { objectsAtRevision } from './revisions.mts';
import { git } from './runner.mts';

interface TreeOfOptions {
  /**
   * A directory inside the checkout to read from.
   */
  readonly cwd: string;
}

/**
 * Resolves the tree a revision carries.
 *
 * @param {string} revision The commit, branch or ref whose tree is read.
 * @param {TreeOfOptions} options The checkout to read from.
 *
 * @throws {CommandError} If git cannot resolve the revision, or cannot run in the directory.
 *
 * @returns {string} The tree's hash.
 */
export const treeOf = (revision: string, { cwd }: TreeOfOptions): string =>
  git(['rev-parse', `${revision}^{tree}`], { cwd }).trim();

/**
 * Defines the state of a checkout a snapshot writes as a tree: its index as staged, or its working
 * state, tracked edits and untracked unignored files alike.
 */
export type TreeSource = 'index' | 'working-tree';

/**
 * Defines which state of a checkout {@link snapshotTree} writes.
 */
export interface SnapshotTreeOptions {
  /**
   * The state written.
   *
   * @default 'working-tree'
   */
  readonly source?: TreeSource;
}

/**
 * Writes the working state into a scratch copy of the checkout's index and the copy as a tree.
 *
 * The scratch index is seeded from the real one so git reuses its stat cache and hashes only what
 * changed since the last `git add`. The copy keeps the real index's timestamp, because git decides
 * which entries to re-hash by comparing each entry's mtime with the index file's own: an entry as
 * new as the index is read rather than trusted. A copy stamped with the present reads as newer than
 * every entry, so a same-size edit made within a second of the last `git add` snapshots as the
 * content the index already held.
 */
const writeWorkingTree = (root: string): string => {
  const realIndex = resolve(root, git(['rev-parse', '--git-path', 'index'], { cwd: root }).trim());
  const directory = mkdtempSync(join(tmpdir(), 'tooling-github-snapshot-'));
  const scratchIndex = join(directory, 'index');
  const options = { cwd: root, env: { GIT_INDEX_FILE: scratchIndex } };
  try {
    if (existsSync(realIndex)) {
      copyFileSync(realIndex, scratchIndex);
      const { atime, mtime } = statSync(realIndex);
      utimesSync(scratchIndex, atime, mtime);
    }
    git(['add', '-A'], options);
    return git(['write-tree'], options).trim();
  } finally {
    rmSync(directory, { force: true, recursive: true });
  }
};

/**
 * Writes a state of a checkout as a tree object, leaving the real index untouched.
 *
 * A snapshot of the working state leaves ignored files out for the reason `git add -A` does, so a
 * build artifact never changes the tree a check was judged over.
 *
 * @param {string} root The checkout root.
 * @param {SnapshotTreeOptions} [options] Which state to write, the working state by default.
 *
 * @throws {CommandError} If git cannot run in the checkout.
 *
 * @returns {string} The tree's hash.
 */
export const snapshotTree = (root: string, options?: SnapshotTreeOptions): string =>
  options?.source === 'index' ? git(['write-tree'], { cwd: root }).trim() : writeWorkingTree(root);

/**
 * Reads each path's entry in a tree, falling back to the file's own hash for a path the tree does
 * not hold, which is how a gitignored configuration file still reaches a digest.
 *
 * @param {string} root The checkout root.
 * @param {string} tree The tree to read the entries from.
 * @param {readonly string[]} paths The repository-relative paths.
 *
 * @throws {CommandError} If git cannot read the tree.
 *
 * @returns {Map<string, string>} Each path's object hash, or `absent` where nothing is there.
 */
export const entriesAt = (
  root: string,
  tree: string,
  paths: readonly string[],
): Map<string, string> => {
  const listed = new Map(
    git(['ls-tree', '--format=%(objectname)%x09%(path)', tree, '--', ...paths], { cwd: root })
      .split('\n')
      .filter(Boolean)
      .map(line => {
        const tab = line.indexOf('\t');
        return [line.slice(tab + 1), line.slice(0, tab)] as const;
      }),
  );
  const resolved = objectsAtRevision(
    paths.filter(path => !listed.has(path)),
    { cwd: root, revision: tree },
  );
  return new Map(
    paths.map(path => {
      const entry = listed.get(path) ?? resolved.get(path);
      if (entry !== undefined) {
        return [path, entry];
      }
      return [path, existsSync(join(root, path)) ? hashObject(root, path) : 'absent'];
    }),
  );
};
