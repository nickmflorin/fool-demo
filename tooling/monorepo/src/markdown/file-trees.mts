import { z } from 'zod';

import { FolderGroups } from '../config/workspaces.mts';

/**
 * Defines the folder groups as one regular-expression alternation, for a pattern that matches a
 * repository path's first segment.
 */
export const FolderGroupAlternation = FolderGroups.join('|');

/**
 * Builds the regular-expression source of one segment of a repository path, its extensions
 * included.
 *
 * @param {string} [extraCharacters='']
 *   Characters the segment may hold beside the usual ones, such as `*` for a glob.
 */
export const pathSegmentSource = (extraCharacters = ''): string =>
  String.raw`[\w$@()[\]${extraCharacters}-]+(?:\.[\w$-]+)*`;

/**
 * Defines the regular-expression source of one segment of a repository path, its extensions
 * included.
 */
export const PathSegment = pathSegmentSource();

const TreeRoot = new RegExp(
  String.raw`^\s*((?:${FolderGroupAlternation})(?:/${PathSegment})*/)\s*(?:#.*)?$`,
);

/**
 * Defines the branch markers of a drawn file tree as one regular-expression source.
 *
 * The source is declared once so the row grammar and the global matcher built from it cannot drift
 * apart.
 */
const TreeMarkerSource = '├──|└──|\\|--|`--';

const TreeRowLine = new RegExp(
  String.raw`^(?<indent>(?:[│|]\s{3}|\s{4})*)(?:${TreeMarkerSource})\s+(?<text>[^\n]+)$`,
);

const TreeEntryName = new RegExp(String.raw`(?:${TreeMarkerSource})[ \t]+(?<name>[^\s#]+)`, 'g');

const TreeRowGroups = z.object({ indent: z.string(), text: z.string() });

const TreeEntryGroups = z.object({ name: z.string() });

const FirstToken = /^[^\s#]+/;

const TreeIndentWidth = 4;

const TrailingSlash = /\/$/;

const FileName = /\.[A-Za-z0-9]+$/;

const TreeConnector = /│|\|(?!--)/g;

/**
 * Defines a stretch of a text, as offsets into it.
 */
export interface TextSpan {
  /**
   * The offset one past the span's last character.
   */
  readonly end: number;
  readonly start: number;
}

/**
 * Reports whether a path names a file rather than a folder, which its last segment's extension
 * decides.
 */
export const isFilePath = (path: string): boolean => FileName.test(path);

/**
 * Defines a file tree in a markdown text: the span its lines cover, and the repository files it
 * lists.
 *
 * Each tree carries its span, so a caller can tell whether a write touches it.
 */
export interface FileTree extends TextSpan {
  /**
   * The repository paths of the files the tree lists, its folders left out.
   */
  readonly paths: readonly string[];
}

interface OpenTree {
  readonly directory: string;
  end: number;
  readonly indent: number;
  readonly paths: string[];
  readonly start: number;
}

/**
 * Lists the file trees of a markdown text, in text order, each rooted at a folder under a folder
 * group.
 *
 * A tree rooted outside a folder group names no repository file, so its entries are skipped.
 */
export const fileTreesOf = (text: string): FileTree[] => {
  const trees: OpenTree[] = [];
  let tree: null | OpenTree = null;
  const parents: string[] = [];
  let start = 0;
  for (const line of text.split('\n')) {
    const end = start + line.length;
    const rootLine = TreeRoot.exec(line);
    const directory = rootLine?.at(1);
    const entry = tree === null ? null : treeRowOf(line.slice(tree.indent));
    if (directory !== undefined) {
      tree = { directory, end, indent: line.length - line.trimStart().length, paths: [], start };
      trees.push(tree);
      parents.length = 0;
    } else if (tree === null || entry === null || entry.name === '') {
      tree = null;
    } else {
      tree.end = end;
      parents.length = entry.depth;
      if (isFilePath(entry.name)) {
        tree.paths.push(`${tree.directory}${[...parents, entry.name].join('/')}`);
      } else {
        parents.push(entry.name.replace(TrailingSlash, ''));
      }
    }
    start = end + 1;
  }
  return trees;
};

/**
 * Defines one entry line of a file tree.
 */
export interface FileTreeEntry {
  /**
   * The line with the `└` marker read as `├`, the ASCII last-child marker as `|--`, and a vertical
   * connector as a space.
   *
   * Appending a sibling rewrites the earlier row's marker, and that rewrite must not count as an
   * edit to that row.
   */
  readonly key: string;
  readonly name: string;
}

const treeKeyOf = (line: string): string =>
  line.trimEnd().replaceAll('└', '├').replaceAll('`--', '|--').replaceAll(TreeConnector, ' ');

/**
 * Defines one row of a drawn file tree, as {@link treeRowOf} reads it.
 */
export interface TreeRow extends FileTreeEntry {
  /**
   * The row's nesting below the tree's root line, counted in four-character indents.
   */
  readonly depth: number;
  /**
   * The text after the branch, any trailing comment included.
   */
  readonly text: string;
}

/**
 * Reads one line of a drawn file tree as a row, or returns null where the line is none.
 *
 * A branch may be `├──`, `└──`, `|--` or `` `-- ``, and each indent `│`, `|` or four spaces. One
 * row grammar serves every reader of a drawn tree, so the design-document reader and the docs
 * validators agree on what a row is.
 */
export const treeRowOf = (line: string): null | TreeRow => {
  const groups = TreeRowLine.exec(line)?.groups;
  if (groups === undefined) {
    return null;
  }
  const { indent, text } = TreeRowGroups.parse(groups);
  return {
    depth: indent.length / TreeIndentWidth,
    key: treeKeyOf(line),
    name: FirstToken.exec(text)?.[0] ?? '',
    text,
  };
};

/**
 * Reads one line as a file tree entry, or returns null where the line is none.
 *
 * The line is read as a {@link TreeRow}, so a box-drawing row, a `|--` row and a `` `-- `` row all
 * count. The entry's key comes from the untrimmed line, so nested entries keep their indent.
 */
export const fileTreeEntryOf = (line: string): FileTreeEntry | null => {
  const row = treeRowOf(line.trimStart());
  return row === null || row.name === '' ? null : { key: treeKeyOf(line), name: row.name };
};

/**
 * Lists the file tree entries of a text, in text order.
 */
export const fileTreeEntriesOf = (text: string): FileTreeEntry[] =>
  text.split('\n').flatMap(line => fileTreeEntryOf(line) ?? []);

/**
 * Lists the file or folder name each file tree entry in a text carries, in text order.
 *
 * Several entries drawn on one line are all found, in each of the four row styles {@link treeRowOf}
 * reads.
 */
export const fileTreeEntryNamesIn = (text: string): string[] =>
  [...text.matchAll(TreeEntryName)].map(match => TreeEntryGroups.parse(match.groups).name);
