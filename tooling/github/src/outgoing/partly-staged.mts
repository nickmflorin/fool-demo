import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { messageOf } from '@larder/node-lib/errors';

import type { MadeStash } from './stashes.mts';

import { entriesOf, git } from '../git/index.mts';

import { deferRestore } from './hide.mts';
import {
  dropOrReport,
  gitOverPaths,
  hidingMessageOf,
  partialRestoreCommandOf,
  PartialStashLabel,
} from './stashes.mts';

/**
 * Records the working tree before a partly staged file is set to its staged content, as a stash on
 * the list rather than a dangling commit, so a run a signal ends mid-check leaves something the
 * next run's orphan scan can name.
 */
const partialBackupOf = (root: string, now: () => number): MadeStash => {
  const sha = git(['stash', 'create'], { cwd: root }).trim();
  const message = hidingMessageOf(root, { label: PartialStashLabel, now });
  git(['stash', 'store', '--quiet', '--message', message, sha], { cwd: root });
  return { message, sha };
};

interface PartlyStagedRestore {
  readonly backup: MadeStash;
  /**
   * The partly staged files the working tree had deleted, which the backup cannot restore:
   * `git stash create` records a staged file deleted on disk at its staged content.
   */
  readonly deleted: ReadonlySet<string>;
  readonly partial: readonly string[];
  /**
   * The contents a fixer left in each partly staged file it rewrote, which that file is expected to
   * hold in place of its staged content.
   */
  readonly rewritten: ReadonlyMap<string, Buffer>;
  readonly root: string;
}

/**
 * Restores each partly staged file's unstaged edits from the backup and drops it, leaving a file
 * that changed while its staged content was checked as it is and keeping the backup for it, as it
 * is kept where git refuses the restore.
 *
 * @returns {null | string}
 *   The line naming the files left as they are or not restored and how to restore them by hand, or
 *   naming a backup git would not drop, or null where every file was restored and the backup
 *   dropped.
 */
const restorePartlyStaged = ({
  backup,
  deleted,
  partial,
  rewritten,
  root,
}: PartlyStagedRestore): null | string => {
  const recoveryOf = (paths: readonly string[]): string =>
    `their unstaged edits are safe in stash ${backup.sha}: restore them with ` +
    `\`${partialRestoreCommandOf(backup.sha, paths)}\`, then drop it.`;
  let moved: string[];
  /* The reads deciding what moved and the deletions put back share the restore's own recovery, so a
     throw in either still names the backup rather than escaping. */
  try {
    const differing = new Set(entriesOf(git(['diff', '--name-only', '-z'], { cwd: root })));
    moved = partial.filter(path => {
      const expected = rewritten.get(path);
      if (expected === undefined) {
        return differing.has(path);
      }
      const absolute = join(root, path);
      return !existsSync(absolute) || !readFileSync(absolute).equals(expected);
    });
    for (const gone of partial.filter(path => !moved.includes(path) && deleted.has(path))) {
      rmSync(join(root, gone), { force: true });
    }
  } catch (error) {
    return (
      `the partly staged files could not be restored (${messageOf(error)}); ` + recoveryOf(partial)
    );
  }
  const edited = partial.filter(path => !moved.includes(path) && !deleted.has(path));
  const lines: string[] = [];
  if (moved.length > 0) {
    lines.push(
      `${moved.join(', ')} changed while their staged content was checked, so nothing was ` +
        `restored over them; ${recoveryOf(moved)}`,
    );
  }
  if (edited.length > 0) {
    try {
      gitOverPaths(['restore', `--source=${backup.sha}`, '--worktree'], edited, root);
    } catch (error) {
      lines.push(
        `${edited.join(', ')} could not be restored (${messageOf(error)}); ${recoveryOf(edited)}`,
      );
    }
  }
  return lines.length > 0 ? lines.join(' ') : dropOrReport(root, backup);
};

/**
 * Defines what a {@link withStagedContent} body hands back.
 *
 * @template T What the bracket returns once the edits are back.
 */
export interface StagedCheck<T> {
  readonly result: T;
  /**
   * The partly staged files the body rewrote, each expected to hold what the body left in it until
   * the restore, which writes the unstaged edits back over the rewrite.
   */
  readonly rewrote: readonly string[];
}

/**
 * Defines the files {@link withStagedContent} sets to their staged content, and where it reports.
 */
export interface StagedContentOptions {
  /**
   * A callback invoked with the command recovering the unstaged edits, before they leave the
   * working tree, and with a line naming a backup the restore had to keep.
   */
  readonly notify: (line: string) => void;
  /**
   * The clock the backup's message records the time it was made from.
   */
  readonly now: () => number;
  /**
   * The staged files that also carry unstaged changes, relative to the checkout's root.
   */
  readonly paths: readonly string[];
}

/**
 * Runs a body with each partly staged file set to its staged content, and writes every file's
 * unstaged edits back once the body settles, or once {@link restoreInterrupted} runs.
 *
 * The working tree is recorded as a stash before any file changes, and the command recovering the
 * edits from it is reported first, so a run a signal ends leaves the edits where the developer is
 * told to look. A file that changed while the body ran, other than as the body said it rewrote it,
 * is left as it is and its backup kept, and the line naming how to restore it goes to `notify`.
 *
 * @returns {Promise<T>} The result the body handed back.
 */
export const withStagedContent = async <T,>(
  root: string,
  body: () => Promise<StagedCheck<T>>,
  { notify, now, paths }: StagedContentOptions,
): Promise<T> => {
  const backup = partialBackupOf(root, now);
  const deleted = new Set(
    entriesOf(git(['diff', '--name-only', '-z', '--diff-filter=D'], { cwd: root })),
  );
  notify(
    `${String(paths.length)} file(s) are partly staged, so their staged content was checked and ` +
      'nothing in them was rewritten; an interrupted run is recovered with ' +
      `\`${partialRestoreCommandOf(backup.sha, paths)}\`.`,
  );
  gitOverPaths(['checkout'], paths, root);
  const rewritten = new Map<string, Buffer>();
  const restore = deferRestore(() => {
    const refusal = restorePartlyStaged({ backup, deleted, partial: paths, rewritten, root });
    if (refusal !== null) {
      notify(refusal);
    }
  });
  try {
    const { result, rewrote } = await body();
    for (const path of rewrote) {
      rewritten.set(path, readFileSync(join(root, path)));
    }
    return result;
  } finally {
    restore();
  }
};
