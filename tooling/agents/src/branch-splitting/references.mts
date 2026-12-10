import type { TreeEntries } from './tree.mts';

const ReferencePattern = /(?<![\w./@-])(?:[\w@.-]+\/)+[\w@-][\w@.-]*\.[A-Za-z]\w*(?![\w/-])/g;

/**
 * Defines the text of a file and the trees a reference in it is judged against.
 */
export interface DanglingArgs {
  /**
   * The tree the file lands in.
   */
  readonly result: TreeEntries;
  /**
   * The tree the file comes from, whose paths a reference may name.
   */
  readonly source: TreeEntries;
  readonly text: string;
}

/**
 * Lists the repository paths a text names, without repeats.
 *
 * @param {string} text The text to read.
 *
 * @returns {string[]} The paths, in the order the text first names them.
 */
export const referencedPathsOf = (text: string): string[] => [
  ...new Set([...text.matchAll(ReferencePattern)].map(match => match[0])),
];

/**
 * Lists the paths a text names that exist in the tree it was written against and are missing from
 * the tree it lands in.
 *
 * A path named in neither tree is left out: it is an example or a path nothing holds, which no
 * landing can break.
 */
export const danglingReferences = ({ result, source, text }: DanglingArgs): string[] =>
  referencedPathsOf(text).filter(path => source.has(path) && !result.has(path));
