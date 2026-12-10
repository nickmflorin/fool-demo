import { DateTime } from 'luxon';
import { messageOf } from '@larder/node-lib/errors';
import type { RunCommand } from '@tooling/lib/processes';
import { isAlive, runToEnd } from '@tooling/lib/processes';
import { shellQuote } from '@tooling/lib/shell';

import { workTreeRootOf } from '../checkouts/index.mts';
import { entriesOf, git, gitOrNull, linesOf } from '../git/index.mts';

/**
 * Defines a stash this module made, found again by its message and dropped by its hash.
 */
export interface MadeStash {
  readonly message: string;
  readonly sha: string;
}

const HidingStashPrefix = 'check-runner: hiding local changes while the checks run';

/**
 * Defines the label a push's stash carries, which marks a stash that hid the staged changes as
 * well.
 */
export const PushStashLabel = 'at a push';

/**
 * Defines the label a partly staged run's backup carries, which marks a backup of the whole working
 * tree.
 */
export const PartialStashLabel = 'partly staged files';

interface HidingMessageOptions {
  readonly label?: string;
  /**
   * The clock the message records the time the stash was made from, in milliseconds since the
   * epoch.
   */
  readonly now: () => number;
}

/**
 * Builds the message a stash this module makes carries, naming the process that made it and the
 * checkout it hid changes in.
 */
export const hidingMessageOf = (root: string, { label, now }: HidingMessageOptions): string =>
  `${HidingStashPrefix} (${label === undefined ? '' : `${label}, `}pid ${String(process.pid)}, ` +
  `${String(now())}) in ${workTreeRootOf(root)}`;

/**
 * Defines which run made a stash, which decides what the advice for one left behind restores.
 */
type StashKind = 'commit' | 'partial' | 'push';

const stashKindOf = (label: string | undefined): StashKind => {
  switch (label) {
    case PartialStashLabel:
      return 'partial';
    case PushStashLabel:
      return 'push';
    default:
      return 'commit';
  }
};

const HidingMessageTail = /^ \((?:([^)]*), )?pid ([1-9]\d*), (\d+)\) in (.+)$/;

/**
 * Defines the message an older version of the pre-push hook gave its own stash, which an
 * interrupted run of that version can still leave on the list.
 */
const LegacyHidingStash = 'pre-push: hiding local changes while the pushed commits are checked';

interface StashEntry {
  readonly ref: string;
  readonly sha: string;
  readonly subject: string;
}

export const stashEntriesOf = (root: string): StashEntry[] =>
  linesOf(gitOrNull(['stash', 'list', '--format=%gd%x09%H%x09%gs'], { cwd: root })).map(line => {
    const fields = line.split('\t');
    /* istanbul ignore next -- `split` yields at least one field and the format puts two tabs in
       every line, so neither fallback is reached; they narrow `at()` without a cast. Permanent. */
    return {
      ref: fields.at(0) ?? '',
      sha: fields.at(1) ?? '',
      subject: fields.slice(2).join('\t'),
    };
  });

/**
 * Defines whose a stash on the list is:
 *
 * 1. **Foreign**: none of this module's
 * 2. **Legacy**: one an older version made, which names no checkout
 * 3. **Named**: one naming the process and the checkout that made it
 */
type StashOwner =
  | {
      readonly checkout: string;
      readonly kind: 'named';
      /**
       * The instant the stash was made, in milliseconds since the epoch.
       */
      readonly madeAt: number;
      readonly pid: number;
      readonly stash: StashKind;
    }
  | { readonly kind: 'foreign' }
  | { readonly kind: 'legacy'; readonly stash: StashKind };

const ownerOf = (subject: string): StashOwner => {
  const start = subject.indexOf(HidingStashPrefix);
  if (start === -1) {
    return subject.includes(LegacyHidingStash)
      ? { kind: 'legacy', stash: 'push' }
      : { kind: 'foreign' };
  }
  const tail = HidingMessageTail.exec(subject.slice(start + HidingStashPrefix.length));
  const pid = tail?.at(2);
  const madeAt = tail?.at(3);
  const checkout = tail?.at(4);
  return pid === undefined || madeAt === undefined || checkout === undefined
    ? { kind: 'legacy', stash: 'commit' }
    : {
        checkout,
        kind: 'named',
        madeAt: Number(madeAt),
        pid: Number(pid),
        stash: stashKindOf(tail?.at(1)),
      };
};

/**
 * Defines the shape `ps -o lstart=` prints a start time in under the C locale, once its runs of
 * spaces are collapsed.
 */
const StartTimeFormat = 'EEE MMM d HH:mm:ss yyyy';

/**
 * Answers whether the run that made a stash is still going: its process is alive, one this user may
 * not signal included, and started no later than the stash was made.
 *
 * A process id is handed out again once its process exits, so a live process that started after the
 * stash is another program, and the run that made the stash has ended.
 */
const isMakerRunning = (
  owner: Extract<StashOwner, { kind: 'named' }>,
  root: string,
  run: RunCommand,
): boolean => {
  if (!isAlive(owner.pid)) {
    return false;
  }
  const result = runToEnd(run, ['ps', '-o', 'lstart=', '-p', String(owner.pid)], {
    cwd: root,
    env: { LC_ALL: 'C', TZ: 'UTC' },
  });
  if (result.status !== 0) {
    return isAlive(owner.pid);
  }
  const started = DateTime.fromFormat(
    result.stdout.trim().replaceAll(/\s+/g, ' '),
    StartTimeFormat,
    {
      locale: 'en-US',
      zone: 'utc',
    },
  );
  return !started.isValid || started.toMillis() <= owner.madeAt;
};

/**
 * Answers whether a checkout a stash names is gone from the clone: no longer one of its worktrees,
 * or one git marks prunable, as it does a worktree whose directory was deleted without
 * `git worktree remove`.
 *
 * Git never marks a locked worktree prunable, so one whose directory is only unmounted, on a drive
 * that is not attached, still reads as live, and its stash is left for it.
 */
const isRemovedCheckout = (checkout: string, root: string): boolean => {
  const entry = git(['worktree', 'list', '--porcelain'], { cwd: root })
    .split('\n\n')
    .map(block => linesOf(block))
    .find(lines => lines.includes(`worktree ${checkout}`));
  return entry === undefined || entry.some(line => /^prunable(?: |$)/.test(line));
};

/**
 * Builds the command that writes a stash's unstaged changes back over the working tree, reading the
 * paths from the stash itself so that no path is quoted for a shell.
 *
 * The paths are the ones where the stashed working tree differs from the stashed index, not from
 * HEAD as `git stash show` lists them: against HEAD, a file that was only staged is restored too,
 * over whatever was written to it since, and a file whose unstaged edit reverted a staged one
 * matches HEAD and is left at its staged content, so the revert is lost.
 */
const stashRestoreCommandOf = (sha: string): string =>
  `git diff-tree -r -z --name-only --no-renames --diff-filter=d ${sha}^2 ${sha} | git ` +
  `--literal-pathspecs restore --source=${sha} --worktree --pathspec-from-file=- ` +
  '--pathspec-file-nul';

/**
 * Builds the command that writes the named files' unstaged edits back from a partly staged run's
 * backup, naming them rather than reading them from the backup.
 *
 * The backup records the whole working tree, so a list read from it also names every file the
 * commit left unstaged, and the command would write those back over whatever was edited since.
 */
export const partialRestoreCommandOf = (sha: string, paths: readonly string[]): string =>
  `git --literal-pathspecs restore --source=${sha} --worktree -- ` +
  paths.map(path => shellQuote(path)).join(' ');

/**
 * Lists the paths `git diff-tree` reports for its arguments, recursing into directories and pairing
 * no rename.
 */
export const diffTreePathsOf = (args: readonly string[], root: string): string[] =>
  entriesOf(git(['diff-tree', '-r', '-z', '--name-only', '--no-renames', ...args], { cwd: root }));

/**
 * Lists the untracked files a stash records, or none where it records no untracked commit.
 */
export const untrackedPathsOf = (sha: string, root: string): string[] =>
  entriesOf(gitOrNull(['ls-tree', '-r', '-z', '--name-only', `${sha}^3`], { cwd: root }) ?? '');

/**
 * Builds the commands that put a stash's changes back, each restoring only the paths the stash
 * itself records, so a commit made since the stash keeps every other path it changed.
 *
 * The restore named is the tree restore rather than `git stash apply`, because an apply merges the
 * stashed working tree over the index, and where a file was partly staged the merge conflicts on
 * the lines the two sides share. A path the stash deleted is left out, because `git restore`
 * refuses the whole list when one path is in neither the source nor the index. Where the stash hid
 * the staged changes too, the working tree alone holds no partly staged file's staged half, so the
 * paths it staged are first restored from its index commit.
 *
 * A partly staged run's backup records the whole working tree, every file the commit left unstaged
 * included, so its command restores only the files whose staged and unstaged halves both differ:
 * writing back any other would revert whatever was edited in it since.
 *
 * A command is named only where its path list holds a path, because `git restore` handed an empty
 * list is fatal, and a pasted chain then stops before the commands after it run.
 */
const restoreCommandsOf = (sha: string, root: string, stash: StashKind): string[] => {
  const unstaged = diffTreePathsOf(['--diff-filter=d', `${sha}^2`, sha], root);
  if (stash === 'partial') {
    const staged = new Set(diffTreePathsOf([`${sha}^1`, `${sha}^2`], root));
    const partlyStaged = unstaged.filter(path => staged.has(path));
    return partlyStaged.length > 0
      ? [`them with \`${partialRestoreCommandOf(sha, partlyStaged)}\``]
      : [];
  }
  const tracked = [
    ...(stash === 'push' && diffTreePathsOf([`${sha}^1`, `${sha}^2`], root).length > 0
      ? [
          `\`git diff-tree -r -z --name-only --no-renames ${sha}^1 ${sha}^2 | git ` +
            `--literal-pathspecs restore --no-recurse-submodules --source=${sha}^2 --staged ` +
            '--worktree --pathspec-from-file=- --pathspec-file-nul`',
        ]
      : []),
    ...(unstaged.length > 0 ? [`\`${stashRestoreCommandOf(sha)}\``] : []),
  ];
  return [
    ...(tracked.length > 0 ? [`them with ${tracked.join(', ')}`] : []),
    /* The flag `--include-untracked` records the untracked parent even when it holds nothing, so
       its tree is listed rather than its existence checked. */
    ...(untrackedPathsOf(sha, root).length > 0
      ? [
          `its untracked files with \`git ls-tree -r -z --name-only ${sha}^3 | git ` +
            `--literal-pathspecs restore --source=${sha}^3 --worktree --pathspec-from-file=- ` +
            '--pathspec-file-nul`',
        ]
      : []),
  ];
};

/**
 * Builds the advice that puts a stash's changes back, or that names how to read it where its paths
 * cannot be read, so a line reporting a stash names it whatever git answers.
 */
export const restoreAdviceOf = (sha: string, root: string, stash: StashKind): string => {
  let restores: string[];
  try {
    restores = restoreCommandsOf(sha, root, stash);
  } catch (error) {
    return (
      `its paths could not be read (${messageOf(error)}), so inspect it with \`git stash show ` +
      `--include-untracked ${sha}\` before restoring it by hand`
    );
  }
  return restores.length > 0
    ? `restore ${restores.join(', ')}, then drop it`
    : 'it holds nothing the checkout is missing, so drop it';
};

export interface OrphanedStashNotesOptions {
  /**
   * The function `ps` runs through, to read the start time of a live process a stash names.
   */
  readonly run: RunCommand;
}

/**
 * Lists the stashes an interrupted run left behind for this checkout to restore, each as a line
 * naming how to restore it: one this checkout's run made, and one a run made in a worktree since
 * removed from the clone, which no other checkout will ever report.
 */
export const orphanedStashNotes = (root: string, { run }: OrphanedStashNotesOptions): string[] => {
  const checkout = workTreeRootOf(root);
  return stashEntriesOf(root).flatMap((entry): string[] => {
    const owner = ownerOf(entry.subject);
    switch (owner.kind) {
      case 'foreign':
        return [];
      case 'legacy':
        return [
          `an earlier run was interrupted before it restored your local changes, which are safe ` +
            `in ${entry.ref}, a stash from an older version of the checks that names no ` +
            'checkout, so it may belong to another worktree; ' +
            `${restoreAdviceOf(entry.sha, root, owner.stash)}.`,
        ];
      case 'named': {
        const isOwn = owner.checkout === checkout;
        if (
          (!isOwn && !isRemovedCheckout(owner.checkout, root)) ||
          isMakerRunning(owner, root, run)
        ) {
          return [];
        }
        const advice = restoreAdviceOf(entry.sha, root, owner.stash);
        return [
          isOwn
            ? 'an earlier run was interrupted before it restored your local changes, which are ' +
              `safe in ${entry.ref}; ${advice}.`
            : `an earlier run in ${owner.checkout}, a worktree since removed, was interrupted ` +
              `before it restored its local changes, which are safe in ${entry.ref} and restore ` +
              `into this checkout; ${advice}.`,
        ];
      }
    }
  });
};

/**
 * Defines how many times a drop re-reads the stash list after finding its entry moved, which is
 * more than any burst of concurrent hook runs on one machine has been seen to need.
 */
const StashDropAttempts = 3;

/**
 * Drops a stash this module made, wherever in the list it has moved to, and only while the entry
 * under its message still resolves to its hash.
 *
 * A stash is dropped by position, and the list is shared across every worktree, so a stash another
 * run pushes between the lookup and the drop shifts every position by one.
 */
const dropStash = (root: string, { message, sha }: MadeStash): void => {
  for (let attempt = 0; attempt < StashDropAttempts; attempt += 1) {
    const entry = stashEntriesOf(root).find(candidate => candidate.subject.endsWith(message));
    if (entry === undefined) {
      return;
    }
    if (git(['rev-parse', entry.ref], { cwd: root }).trim() === sha) {
      git(['stash', 'drop', '--quiet', entry.ref], { cwd: root });
      return;
    }
  }
};

/**
 * Drops a stash whose changes are back in place, naming it where git refuses the drop.
 *
 * @returns {null | string}
 *   The line naming the stash left on the list, or null where it was dropped.
 */
export const dropOrReport = (root: string, stash: MadeStash): null | string => {
  try {
    dropStash(root, stash);
  } catch (error) {
    return (
      `the changes were restored, but stash ${stash.sha} could not be dropped ` +
      `(${messageOf(error)}), so it stays on the list; drop it by hand.`
    );
  }
  return null;
};

/**
 * Runs a git command over a list of paths, each read as the literal path it names.
 *
 * A path opening with `:` is otherwise read as pathspec magic, and git refuses the whole list over
 * the one path it cannot match.
 */
export const gitOverPaths = (
  args: readonly string[],
  paths: readonly string[],
  root: string,
): string =>
  git(['--literal-pathspecs', ...args, '--pathspec-from-file=-', '--pathspec-file-nul'], {
    cwd: root,
    input: paths.join('\0'),
  });
