import { git } from '@tooling/github/git/runner';

const HunkHeader = /^@@ -(\d+)(?:,(\d+))? \+\d+(?:,\d+)? @@/;

/**
 * Defines one contiguous change between two versions of a file.
 */
export interface Hunk {
  readonly added: readonly string[];
  /**
   * The position of the hunk among the file's hunks, from 0.
   */
  readonly index: number;
  /**
   * The number of lines of the earlier version the change replaces, 0 for a pure insertion.
   */
  readonly oldLines: number;
  /**
   * The 1-based line of the earlier version the change starts at, or for a pure insertion the line
   * it follows.
   */
  readonly oldStart: number;
  readonly removed: readonly string[];
}

/**
 * Defines the two versions of a file and the checkout whose object store holds them.
 */
export interface HunksArgs {
  readonly after: string;
  readonly before: string;
  readonly cwd: string;
}

const linesOf = (text: string): string[] => {
  if (text === '') {
    return [];
  }
  const lines = text.split('\n');
  return text.endsWith('\n') ? lines.slice(0, -1) : lines;
};

/**
 * Lists the contiguous changes that turn one version of a file into another, each with no
 * surrounding context, so any subset of them applies on its own.
 *
 * @param {HunksArgs} args The two versions and the checkout holding git's object store.
 *
 * @returns {Hunk[]} The hunks in file order, empty where the versions are the same.
 */
export const hunksBetween = ({ after, before, cwd }: HunksArgs): Hunk[] => {
  const objectOf = (text: string): string =>
    git(['hash-object', '-w', '--stdin'], { cwd, input: text }).trim();
  const diff = git(['diff', '--no-color', '-U0', objectOf(before), objectOf(after)], { cwd });
  const hunks: { added: string[]; oldLines: number; oldStart: number; removed: string[] }[] = [];
  for (const line of diff.split('\n')) {
    const header = HunkHeader.exec(line);
    if (header !== null) {
      hunks.push({
        added: [],
        oldLines: Number(header.at(2) ?? '1'),
        oldStart: Number(header.at(1)),
        removed: [],
      });
    } else if (hunks.length > 0 && line.startsWith('+')) {
      hunks.at(-1)?.added.push(line.slice(1));
    } else if (hunks.length > 0 && line.startsWith('-')) {
      hunks.at(-1)?.removed.push(line.slice(1));
    }
  }
  return hunks.map((hunk, index) => ({ ...hunk, index }));
};

/**
 * Applies a chosen subset of the hunks between two versions of a file to the earlier version, so
 * the result holds those changes and none of the others.
 *
 * @param {string} before The earlier version.
 * @param {readonly Hunk[]} hunks Every hunk between the earlier version and the later one.
 * @param {readonly number[]} chosen The indices of the hunks to apply.
 * @param {string} after
 *   The later version, whose final newline a chosen hunk at the end of the file takes.
 *
 * @returns {string} The earlier version with the chosen hunks applied.
 */
export const applyHunks = (
  before: string,
  hunks: readonly Hunk[],
  chosen: readonly number[],
  after: string,
): string => {
  const source = linesOf(before);
  const picked = new Set(chosen);
  const result: string[] = [];
  let cursor = 0;
  let endsWithNewline = before.endsWith('\n') || before === '';
  for (const hunk of hunks) {
    const start = hunk.oldLines === 0 ? hunk.oldStart : hunk.oldStart - 1;
    if (picked.has(hunk.index) && start + hunk.oldLines >= source.length) {
      endsWithNewline = after.endsWith('\n');
    }
    result.push(...source.slice(cursor, start));
    result.push(
      ...(picked.has(hunk.index) ? hunk.added : source.slice(start, start + hunk.oldLines)),
    );
    cursor = start + hunk.oldLines;
  }
  result.push(...source.slice(cursor));
  return result.length === 0 ? '' : `${result.join('\n')}${endsWithNewline ? '\n' : ''}`;
};
