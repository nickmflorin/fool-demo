import { readFileSync } from 'node:fs';
import { relative } from 'node:path';

import { workingTreeParentsOf } from '@tooling/github/git';
import type { JsdocBlock } from '@tooling/monorepo/model';

import type { LineTest } from './eslint.mts';
import type { CheckOutcome, CheckRun } from './outcome.mts';

import {
  blockKeyOf,
  carriedBlockKeysSinceAny,
  isCheckedFile,
  JsdocGuidance,
  parseJsdocBlocks,
  shapeFindingsOf,
} from '../../jsdoc/index.mts';

import { changedLinesOf } from './eslint.mts';
import { EmptyOutcome } from './outcome.mts';

/**
 * Defines one file to check, inside its checkout.
 */
export interface CheckedFile {
  /**
   * The text of every block that any parent of the commit holds in a file the working tree changed
   * or deleted, read once over the checkout, where the caller judges many files.
   *
   * @default the carried keys among the file's changed blocks, against every parent of the commit
   */
  readonly carried?: ReadonlySet<string>;
  /**
   * The file's blocks with a line the working tree changed, parsed once where the caller already
   * holds them.
   *
   * @default the blocks of the file with a line `isChanged` accepts
   */
  readonly changed?: readonly JsdocBlock[];
  /**
   * The file's absolute path.
   */
  readonly file: string;
  /**
   * The lines of the file the working tree changed against every parent of the commit, read once
   * over the checkout where the caller judges many files.
   *
   * @default changedLinesOf([file], root)(file)
   */
  readonly isChanged?: LineTest;
  /**
   * The absolute root of the checkout the file sits in.
   */
  readonly root: string;
}

/**
 * Lists the blocks of a file with a line the working tree changed.
 *
 * @param {string} file The file's absolute path.
 * @param {LineTest} isChanged Whether a line of the file changed.
 *
 * @returns {JsdocBlock[]} The blocks, in file order.
 */
const changedBlocksOf = (file: string, isChanged: LineTest): JsdocBlock[] =>
  parseJsdocBlocks(readFileSync(file, 'utf8'), { isTsx: file.endsWith('.tsx') }).filter(block => {
    for (let line = block.line; line <= block.endLine; line += 1) {
      if (isChanged(line)) {
        return true;
      }
    }
    return false;
  });

/**
 * Lists the findings for one file, on the blocks the working tree changed.
 *
 * A block is judged where any of its lines changed against every parent of the commit, and every
 * block of an untracked file is, so a file touched for one edit is not held on the blocks it
 * inherited, and a file the working tree moved is not held on the blocks it carried from its old
 * path. A block whose text any parent holds verbatim in a file that changed is carried too, which
 * is what a file split in two does to its blocks, and what keeps a merge commit from being held on
 * blocks another branch wrote.
 *
 * @returns {string[]} The finding lines, each naming the file relative to the root and the line.
 */
export const fileFindingsOf = ({
  carried,
  changed: given,
  file,
  isChanged,
  root,
}: CheckedFile): string[] => {
  const changed = given ?? changedBlocksOf(file, isChanged ?? changedLinesOf([file], root)(file));
  const carriedTexts =
    carried ??
    carriedBlockKeysSinceAny({
      among: new Set(changed.map(blockKeyOf)),
      root,
      since: workingTreeParentsOf(root),
    });
  const path = relative(root, file);
  return changed
    .filter(block => !carriedTexts.has(blockKeyOf(block)))
    .flatMap(block =>
      shapeFindingsOf(block).map(message => `${path}:${String(block.line)} ${message}`),
    );
};

/**
 * Runs the JSDoc shape check over the files and reports every block whose opening, tags or shape do
 * not fit the declaration beneath it.
 *
 * Nothing is rewritten: which sentence a block should open on is the writer's, and a block that
 * fails is as often one that should not exist as one that should be reworded.
 *
 * @returns {CheckOutcome} The finding lines; empty when every changed block fits.
 */
export const runJsdoc = ({ files, root }: CheckRun): CheckOutcome => {
  const checked = files.filter(isCheckedFile);
  if (checked.length === 0) {
    return EmptyOutcome;
  }
  const lineTestOf = changedLinesOf(checked, root);
  const changedOf = checked.map(file => ({
    changed: changedBlocksOf(file, lineTestOf(file)),
    file,
  }));
  const carried = carriedBlockKeysSinceAny({
    among: new Set(changedOf.flatMap(({ changed }) => changed.map(blockKeyOf))),
    root,
    since: workingTreeParentsOf(root),
  });
  const byFile = changedOf.map(({ changed, file }) => ({
    file,
    findings: fileFindingsOf({ carried, changed, file, root }),
  }));
  const findings = byFile.flatMap(entry => entry.findings);
  return {
    ...EmptyOutcome,
    findings,
    guidance: findings.length > 0 ? JsdocGuidance : '',
    passed: byFile.filter(entry => entry.findings.length === 0).map(entry => entry.file),
  };
};
