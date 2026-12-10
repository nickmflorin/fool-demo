import type { TreeEntries, TreeEntry } from './tree.mts';

/**
 * Defines one path a split branch sets: the entry it holds afterwards, or `null` where the branch
 * removes the path.
 */
export interface PathChange {
  readonly entry: null | TreeEntry;
  readonly path: string;
}

/**
 * Defines the trees a branch is cut between and the paths it takes from the source.
 */
export interface ChangesArgs {
  readonly parent: TreeEntries;
  /**
   * The paths the branch takes from the source, where a path ending in a slash selects every path
   * beneath it.
   */
  readonly paths: readonly string[];
  readonly source: TreeEntries;
}

const selectedPaths = ({ parent, paths, source }: ChangesArgs): Set<string> => {
  const known = [...new Set([...parent.keys(), ...source.keys()])];
  return new Set(
    paths.flatMap(path =>
      path.endsWith('/') ? known.filter(each => each.startsWith(path)) : path,
    ),
  );
};

/**
 * Lists what a branch must set so that each selected path holds the source's content, leaving every
 * path the parent already holds identically out.
 *
 * A path the source lacks is removed when the parent holds it, so a deletion or the old half of a
 * rename travels with the paths that name it.
 *
 * @returns {PathChange[]} The changes, sorted by path.
 */
export const changesFor = (args: ChangesArgs): PathChange[] =>
  [...selectedPaths(args)].toSorted().flatMap((path): PathChange[] => {
    const wanted = args.source.get(path);
    const held = args.parent.get(path);
    if (wanted === undefined) {
      return held === undefined ? [] : [{ entry: null, path }];
    }
    return held?.object === wanted.object && held.mode === wanted.mode
      ? []
      : [{ entry: wanted, path }];
  });

export const entriesAfter = (parent: TreeEntries, changes: readonly PathChange[]): TreeEntries => {
  const entries = new Map(parent);
  for (const { entry, path } of changes) {
    if (entry === null) {
      entries.delete(path);
    } else {
      entries.set(path, entry);
    }
  }
  return entries;
};
