import { git, gitOrNull } from '@tooling/github/git/runner';

/**
 * Describes one path of a tree: its file mode and the id of the object stored there.
 */
export interface TreeEntry {
  readonly mode: string;
  readonly object: string;
}

/**
 * Defines every file of a tree, keyed by its path from the repository root.
 */
export type TreeEntries = ReadonlyMap<string, TreeEntry>;

/**
 * Defines where a tree is read: the checkout holding its object store, and the ref naming it.
 */
export interface TreeSource {
  readonly cwd: string;
  readonly ref: string;
}

const EntryPattern = /^(\d+) \w+ ([0-9a-f]+)\t(.+)$/;

export const treeEntriesOf = ({ cwd, ref }: TreeSource): TreeEntries => {
  const entries = new Map<string, TreeEntry>();
  for (const line of git(['ls-tree', '-r', '-z', '--full-tree', ref], { cwd }).split('\0')) {
    const match = EntryPattern.exec(line);
    const [mode, object, path] = [match?.at(1), match?.at(2), match?.at(3)];
    if (mode !== undefined && object !== undefined && path !== undefined) {
      entries.set(path, { mode, object });
    }
  }
  return entries;
};

/**
 * Defines a file at a ref, in the checkout whose object store holds it.
 */
export interface TextAtArgs extends TreeSource {
  readonly path: string;
}

/**
 * Reads a file as a ref holds it.
 *
 * @param {TextAtArgs} args The checkout, the ref and the file's path.
 *
 * @returns {string} The file's text, empty where the ref holds no such file.
 */
export const textAt = ({ cwd, path, ref }: TextAtArgs): string =>
  gitOrNull(['show', `${ref}:${path}`], { cwd }) ?? '';

/**
 * Lists the paths at which two trees differ, whether a path is missing from one or holds other
 * content or another mode in each.
 *
 * @param {TreeEntries} left The first tree.
 * @param {TreeEntries} right The second tree.
 *
 * @returns {string[]} The differing paths, sorted.
 */
export const differingPaths = (left: TreeEntries, right: TreeEntries): string[] =>
  [...new Set([...left.keys(), ...right.keys()])]
    .filter(path => {
      const leftEntry = left.get(path);
      const rightEntry = right.get(path);
      return leftEntry?.object !== rightEntry?.object || leftEntry?.mode !== rightEntry?.mode;
    })
    .toSorted();
