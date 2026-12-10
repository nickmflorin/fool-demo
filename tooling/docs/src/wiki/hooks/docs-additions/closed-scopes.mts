import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { withoutFencedLines } from '@tooling/lib/markdown';
import { Paths } from '@tooling/monorepo/config/paths';

import { HeadingStart, OpeningMarker } from './constants.mts';

/**
 * Defines the pattern matching a markdown heading at any level.
 */
const HeadingLine = /^#{1,6} .+$/gm;

/**
 * Defines the trees this hook reads a marker in.
 *
 * A marker elsewhere is inert rather than an error: the hook governs documentation, and a comment
 * of that shape in a source file means nothing to it.
 */
const GovernedPrefixes = [
  Paths.docs.withTrailingSlash,
  Paths['rule-library'].withTrailingSlash,
  Paths.rules.withTrailingSlash,
];

export const isGoverned = (repoPath: string): boolean =>
  GovernedPrefixes.some(prefix => repoPath.startsWith(prefix));

/**
 * Defines the scope a marker closes, and why.
 */
export interface ClosedScope {
  /**
   * The path of the file the marker sits in, relative to the checkout.
   */
  readonly declaredIn: string;
  /**
   * The reason the marker itself states.
   */
  readonly reason: string;
  /**
   * Whether the marker closes the module rather than the one file it sits in.
   */
  readonly whole: 'file' | 'module';
}

/**
 * Reads the marker a document declares before its first heading, where it declares one.
 *
 * A marker below the first heading opens a region rather than closing the file, so the text before
 * that heading is the only part a file-level marker can sit in.
 *
 * @param {string} text The document.
 *
 * @returns {string | null} The reason, or null where the document declares no file-level marker.
 */
export const fileMarkerIn = (text: string): null | string => {
  const live = withoutFencedLines(text, { fill: 'empty' });
  const firstHeading = HeadingStart.exec(live);
  const preamble = firstHeading === null ? live : live.slice(0, firstHeading.index);
  return OpeningMarker.exec(preamble)?.groups?.reason ?? null;
};

/**
 * Resolves whether a document is closed to additions, by its own marker or by its module's.
 *
 * A module's marker is read from the `index.md` of every directory above the file, so closing a
 * module is one edit rather than one per page in it. A region marker inside the document is not
 * this: it closes a passage rather than the document, and {@link regionAdditionIn} reads it.
 *
 * @param {string} root The checkout root.
 * @param {string} repoPath The document's path, relative to that root.
 * @param {string} before The document as it stands, or the empty string where it is new.
 *
 * @returns {ClosedScope | null} The scope, or null where nothing closes the document.
 */
export const closedScopeFor = (
  root: string,
  repoPath: string,
  before: string,
): ClosedScope | null => {
  if (!isGoverned(repoPath)) {
    return null;
  }
  if (!repoPath.endsWith('/index.md')) {
    const own = fileMarkerIn(before);
    if (own !== null) {
      return { declaredIn: repoPath, reason: own, whole: 'file' };
    }
  }
  let directory = dirname(repoPath);
  while (directory !== '.' && directory !== '') {
    const index = join(directory, 'index.md');
    const indexPath = resolve(root, index);
    if (existsSync(indexPath)) {
      const reason = fileMarkerIn(readFileSync(indexPath, 'utf8'));
      if (reason !== null) {
        return { declaredIn: index, reason, whole: 'module' };
      }
    }
    directory = dirname(directory);
  }
  return null;
};

/**
 * Lists the headings one text carries that another does not.
 *
 * @param {string} before The document as it stands.
 * @param {string} after The document as the write would leave it.
 *
 * @returns {string[]} The headings the write introduces, in the order they appear.
 */
export const addedHeadings = (before: string, after: string): string[] => {
  const existing = new Set(withoutFencedLines(before, { fill: 'empty' }).match(HeadingLine) ?? []);
  return (withoutFencedLines(after, { fill: 'empty' }).match(HeadingLine) ?? []).filter(
    heading => !existing.has(heading),
  );
};
