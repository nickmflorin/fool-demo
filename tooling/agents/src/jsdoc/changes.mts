import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { baseOf, changedFiles, changedLines, entriesOf } from '@tooling/github/git';
import { git } from '@tooling/github/git/runner';
import type { JsdocBlock } from '@tooling/monorepo/model';
import { isCheckedFile, parseJsdocBlocks } from '@tooling/monorepo/model';

import { blockKeyOf, carriedBlockKeysSince } from './carried.mts';

/**
 * Defines the change a set of blocks is read from: a checkout, measured from a ref.
 */
export interface ChangeRange {
  /**
   * The ref the change is measured against.
   */
  readonly base: string;
  /**
   * The checkout the diff is read in.
   */
  readonly root: string;
}

/**
 * Defines one JSDoc block and the file it sits in.
 */
export interface FileBlock {
  readonly block: JsdocBlock;
  /**
   * The file, relative to the checkout's root.
   */
  readonly file: string;
}

/**
 * Defines the checkout a file is read from.
 */
export interface BlocksOfOptions {
  /**
   * The checkout's root, which the file's path is relative to.
   */
  readonly root: string;
}

/**
 * Lists the JSDoc blocks in a file, each with the file it sits in.
 *
 * @param {string} file The file, relative to the checkout's root.
 * @param {BlocksOfOptions} options The checkout the file is read from.
 *
 * @returns {FileBlock[]} The blocks, in the order the file holds them.
 */
export const blocksOf = (file: string, { root }: BlocksOfOptions): FileBlock[] =>
  parseJsdocBlocks(readFileSync(resolve(root, file), 'utf8'), {
    isTsx: file.endsWith('.tsx'),
  }).map(block => ({ block, file }));

/**
 * Lists the JSDoc blocks a change touched since a ref: each block with a line the commits since the
 * branch point or the working tree changed, and every block of a checked file git does not track.
 *
 * The change is measured from the branch point rather than the ref's tip. Measured from the tip,
 * every line the ref gained on a file the change also touches reads as a line the change touched,
 * so the listing carries blocks the change never wrote.
 *
 * A block whose kind and text a changed or deleted file held at the branch point was written before
 * the change and has only moved, so it is left out.
 *
 * @throws {Error} If `HEAD` shares no merge base with the ref.
 *
 * @returns {FileBlock[]} The blocks, file by file in path order.
 */
export const changedBlocksSince = (range: ChangeRange): FileBlock[] => {
  const { commit } = baseOf(range.root, { ref: range.base });
  if (commit === null) {
    throw new Error(`HEAD shares no merge base with ${range.base}`);
  }
  const untracked = entriesOf(
    git(['ls-files', '-z', '--others', '--exclude-standard'], { cwd: range.root }),
  ).filter(isCheckedFile);
  const files = changedFiles(range.root, { since: commit, untracked: false }).filter(isCheckedFile);
  const changed = [...changedLines(range.root, { files, since: commit })].flatMap(
    ([file, { isChanged }]) =>
      blocksOf(file, range).filter(({ block }) => {
        for (let line = block.line; line <= block.endLine; line += 1) {
          if (isChanged(line)) {
            return true;
          }
        }
        return false;
      }),
  );
  const touched = [...changed, ...untracked.sort().flatMap(file => blocksOf(file, range))];
  const carried = carriedBlockKeysSince({
    among: new Set(touched.map(({ block }) => blockKeyOf(block))),
    root: range.root,
    since: commit,
  });
  return touched.filter(({ block }) => !carried.has(blockKeyOf(block)));
};
