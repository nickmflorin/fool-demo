/**
 * Defines one entry of a folder's listing.
 */
export interface TreeEntry {
  isFolder: boolean;
  name: string;
  path: string;
}

/**
 * Defines every tracked folder's listing, folders before files, under its path; the root's is ''.
 */
export type TourTree = ReadonlyMap<string, readonly TreeEntry[]>;

/**
 * Defines a drawn row of the tree: an entry, or a count of the entries left out.
 */
export type TreeRow =
  | (TreeEntry & { depth: number; isOpen: boolean; kind: 'entry' })
  | { count: number; depth: number; kind: 'more' };

/**
 * Returns the folders a path is in, outermost first.
 */
export const foldersOf = (path: string): string[] =>
  path
    .split('/')
    .slice(0, -1)
    .map((_name, index, names) => names.slice(0, index + 1).join('/'));

/**
 * Arranges tracked paths as folders and their listings.
 */
export const tourTree = (files: readonly string[]): TourTree => {
  const folders = new Map<string, Map<string, TreeEntry>>([['', new Map()]]);
  for (const file of files) {
    for (const path of [...foldersOf(file), file]) {
      const cut = path.lastIndexOf('/');
      const parent = path.slice(0, Math.max(0, cut));
      const listing = folders.get(parent) ?? new Map<string, TreeEntry>();
      folders.set(parent, listing);
      listing.set(path, { isFolder: path !== file, name: path.slice(cut + 1), path });
    }
  }
  return new Map(
    [...folders].map(([folder, listing]) => [
      folder,
      [...listing.values()].sort(
        (a, b) => Number(b.isFolder) - Number(a.isFolder) || (a.name < b.name ? -1 : 1),
      ),
    ]),
  );
};

/**
 * Returns the tree's rows with the open folders' listings under them, each cut to its first `most`
 * entries. An open folder and a pinned entry are never cut.
 */
const rowsWithin = (
  tree: TourTree,
  open: ReadonlySet<string>,
  pinned: ReadonlySet<string>,
  most: number,
  folder = '',
  depth = 0,
): TreeRow[] => {
  const listing = tree.get(folder) ?? [];
  const kept = listing.filter(
    ({ path }, index) => index < most || open.has(path) || pinned.has(path),
  );
  // A count of one takes the row its entry would, so the entry is shown.
  const shown = listing.length - kept.length === 1 ? listing : kept;
  return [
    ...shown.flatMap((entry): TreeRow[] => [
      { ...entry, depth, isOpen: open.has(entry.path), kind: 'entry' },
      ...(open.has(entry.path) ? rowsWithin(tree, open, pinned, most, entry.path, depth + 1) : []),
    ]),
    ...(shown.length === listing.length
      ? []
      : [{ count: listing.length - shown.length, depth, kind: 'more' } as const]),
  ];
};

/**
 * Returns the tree's rows in as many as `height`, by cutting every listing to the same length, so
 * every pinned entry is on screen at once and nothing has to scroll to it.
 */
export const fittedRows = (
  tree: TourTree,
  open: ReadonlySet<string>,
  pinned: ReadonlySet<string>,
  height: number,
): TreeRow[] => {
  for (let most = height; most > 0; most -= 1) {
    const rows = rowsWithin(tree, open, pinned, most);
    if (rows.length <= height) {
      return rows;
    }
  }
  return rowsWithin(tree, open, pinned, 0).slice(0, height);
};

/**
 * Returns the rows in view when the whole tree has scrolled a share of the way, from 0 at the top
 * to 1 where the end of the open folders' listings is in view.
 */
export const scrolledRows = (
  tree: TourTree,
  open: ReadonlySet<string>,
  share: number,
  height: number,
): TreeRow[] => {
  const rows = rowsWithin(tree, open, new Set(), Number.POSITIVE_INFINITY);
  const last = rows.findLastIndex(row => row.depth > 0);
  const top = Math.round(share * Math.max(0, last + 3 - height));
  return rows.slice(top, top + height);
};
