import { existsSync, lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { messageOf } from '@larder/node-lib/errors';
import { shellQuote } from '@tooling/lib/shell';
import type { GitTrigger } from '@tooling/monorepo/config/checks';

import type { MadeStash } from './stashes.mts';

import { entriesOf, git, linesOf, snapshotTree } from '../git/index.mts';

import {
  diffTreePathsOf,
  dropOrReport,
  gitOverPaths,
  hidingMessageOf,
  PushStashLabel,
  restoreAdviceOf,
  stashEntriesOf,
  untrackedPathsOf,
} from './stashes.mts';

/**
 * Describes one file under the git directory that records an operation in progress, read before a
 * stash and written back after it.
 */
interface BranchStateFile {
  readonly contents: Buffer;
  readonly path: string;
}

/**
 * Defines a stash a git trigger made to hide what the commit or push does not carry, across the
 * whole tree or within the pathspecs the stash was limited to.
 */
export interface HiddenChanges extends MadeStash {
  /**
   * The files recording a merge, a cherry-pick or a revert in progress, as they were before the
   * stash was made.
   */
  readonly branchState: readonly BranchStateFile[];
  /**
   * The tree the index recorded once the stash was made, which every tracked file then matched.
   */
  readonly indexTree: string;
  /**
   * The pathspecs the stash was limited to, or `null` where it covers the whole tree.
   */
  readonly pathspecs: null | readonly string[];
}

/**
 * Defines the files under the git directory that record an operation the next commit concludes.
 *
 * The command `git stash push` resets the working tree with no pathspec, and such a reset deletes
 * every one of these, so a commit that concludes a merge dies on the missing `MERGE_HEAD` and a
 * retry records a single-parent commit with the merge's content and none of its ancestry.
 */
const BranchStateFiles = [
  'MERGE_HEAD',
  'MERGE_MODE',
  'MERGE_MSG',
  'SQUASH_MSG',
  'CHERRY_PICK_HEAD',
  'REVERT_HEAD',
];

const branchStateOf = (root: string): BranchStateFile[] =>
  linesOf(
    git(['rev-parse', ...BranchStateFiles.flatMap(name => ['--git-path', name])], { cwd: root }),
  ).flatMap(path => {
    const absolute = resolve(root, path);
    return existsSync(absolute) ? [{ contents: readFileSync(absolute), path: absolute }] : [];
  });

const PendingRestores = new Set<() => void>();

/**
 * Registers a restore to run if the process is told to stop before the run that needs it ends,
 * handing back the call that runs it once and forgets it.
 *
 * A signal ends the process without running any `finally`, and what a restore puts back is the
 * developer's unstaged work, so a run that hid it keeps the restore reachable from the signal
 * handler the entry point installs.
 */
export const deferRestore = (restore: () => void): (() => void) => {
  PendingRestores.add(restore);
  return () => {
    if (PendingRestores.delete(restore)) {
      restore();
    }
  };
};

/**
 * Puts back everything a {@link withHiddenChanges} or a {@link withStagedContent} body still has
 * hidden, in the order the brackets were entered, each at most once.
 *
 * The entry point calls this from its signal handler, so an interrupted commit leaves the working
 * tree as the developer had it rather than at the content the run was checking.
 */
export const restoreInterrupted = (): void => {
  for (const restore of [...PendingRestores]) {
    PendingRestores.delete(restore);
    restore();
  }
};

interface RestoreOptions {
  /**
   * Whether the staged changes stay in place, which a commit wants and a push does not.
   */
  readonly keepIndex: boolean;
  readonly root: string;
}

interface HideOptions extends RestoreOptions {
  /**
   * The clock the stash's message records the time it was made from.
   */
  readonly now: () => number;
  /**
   * The pathspecs to limit the hide to, or `null` to hide the whole tree.
   */
  readonly pathspecs: null | readonly string[];
}

/**
 * Resolves the pathspecs a hide is limited to, or `null` where it hides the whole tree.
 *
 * A limit holds only for a commit whose every pathspec matches a tracked file, because the
 * `--keep-index` step of `git stash push` fails on a pathspec that names no tracked file
 * (`error: pathspec ... did not match any file(s) known to git`), and fails only once the stash is
 * already made.
 */
const limitOf = ({
  keepIndex,
  pathspecs,
  root,
}: Pick<HideOptions, 'keepIndex' | 'pathspecs' | 'root'>): null | readonly string[] =>
  keepIndex &&
  pathspecs !== null &&
  pathspecs.length > 0 &&
  pathspecs.every(
    pathspec => entriesOf(git(['ls-files', '-z', '--', pathspec], { cwd: root })).length > 0,
  )
    ? pathspecs
    : null;

/**
 * Hides the changes the git operation does not carry, within `pathspecs` for a commit and across
 * the whole tree otherwise, so a check sees exactly what is committed: unstaged edits and untracked
 * files, and for a push the staged changes too.
 *
 * A limited hide lists every untracked file, because git's default listing collapses an untracked
 * directory to one entry, and a glob pathspec cannot match a file inside that entry.
 *
 * Every worktree and every concurrent session shares the stash list, so the stash is found by a
 * message no other run carries and restored by its hash, never by its position. A submodule is left
 * out of the comparison, because `git stash` records nothing of one: a tree whose only change is a
 * submodule checked out off its recorded commit has nothing to hide.
 *
 * @returns {HiddenChanges | null} The stash, or null where there was nothing to hide.
 */
export const hideChanges = ({
  keepIndex,
  now,
  pathspecs,
  root,
}: HideOptions): HiddenChanges | null => {
  const limit = limitOf({ keepIndex, pathspecs, root });
  const changes = linesOf(
    git(
      limit === null
        ? ['status', '--porcelain', '--untracked-files=normal', '--ignore-submodules']
        : ['status', '--porcelain', '--untracked-files=all', '--ignore-submodules', '--', ...limit],
      { cwd: root },
    ),
  );
  /* The second porcelain column is the working tree: a space there is a staged-only change, which a
     commit carries and so has nothing to hide. */
  const toHide = keepIndex ? changes.filter(line => line[1] !== ' ') : changes;
  if (toHide.length === 0) {
    return null;
  }
  const branchState = branchStateOf(root);
  const message = hidingMessageOf(root, { label: keepIndex ? undefined : PushStashLabel, now });
  git(
    [
      'stash',
      'push',
      '--include-untracked',
      '--quiet',
      ...(keepIndex ? ['--keep-index'] : []),
      '--message',
      message,
      ...(limit === null ? [] : ['--', ...limit]),
    ],
    { cwd: root },
  );
  const entry = stashEntriesOf(root).find(candidate => candidate.subject.endsWith(message));
  /* istanbul ignore if -- a stash `git stash push` just made is in the list it reads back, so the
     throw guards an invariant no type expresses. Permanent: the lookup is typed as a possible miss
     whatever the list holds. */
  if (entry === undefined) {
    throw new Error(`the stash "${message}" was made and then could not be found`);
  }
  return {
    branchState,
    indexTree: snapshotTree(root, { source: 'index' }),
    message,
    pathspecs: limit,
    sha: entry.sha,
  };
};

const isOnDisk = (path: string): boolean =>
  lstatSync(path, { throwIfNoEntry: false }) !== undefined;

/**
 * Lists the paths a restore of {@link hideChanges}'s stash would write over that changed after the
 * stash was made: a tracked file or a staged entry within the stash's pathspecs that no longer
 * matches the index the stash left, and a path the stash records but left absent that something
 * has since created.
 *
 * A submodule is left out of the working tree's side and of the recorded paths: the stash never
 * moves one, so one checked out off its recorded commit, or added and left on disk when the stash
 * cleared the index, differs from the stash on every run without anything having changed.
 */
const movedSinceHiding = (hidden: HiddenChanges, root: string): string[] => {
  const addedIn = (tree: string): string[] =>
    entriesOf(
      git(
        [
          'diff-tree',
          '-r',
          '--name-only',
          '-z',
          '--diff-filter=A',
          '--ignore-submodules',
          hidden.indexTree,
          tree,
        ],
        { cwd: root },
      ),
    );
  const recorded = [
    ...addedIn(hidden.sha),
    ...addedIn(`${hidden.sha}^2`),
    ...untrackedPathsOf(hidden.sha, root),
  ];
  const limit = hidden.pathspecs === null ? [] : ['--', ...hidden.pathspecs];
  return [
    ...new Set([
      ...entriesOf(
        git(['diff-index', '--cached', '--name-only', '-z', hidden.indexTree, ...limit], {
          cwd: root,
        }),
      ),
      ...entriesOf(
        git(['diff', '--name-only', '-z', '--ignore-submodules', ...limit], { cwd: root }),
      ),
      ...recorded.filter(path => isOnDisk(join(root, path))),
    ]),
  ];
};

/**
 * Writes what {@link hideChanges} hid back over the index, for a push, and over the working tree
 * within the pathspecs the stash was limited to.
 *
 * The index is reset from the stash's index commit with the working tree updated to match, so a
 * staged deletion leaves no file behind and an untouched file keeps its stat data rather than being
 * rewritten. Neither write descends into a submodule, which `submodule.recurse` would otherwise
 * reset to its recorded commit.
 */
const writeHidden = (hidden: HiddenChanges, { keepIndex, root }: RestoreOptions): void => {
  if (!keepIndex) {
    git(['read-tree', '--no-recurse-submodules', '--reset', '-u', `${hidden.sha}^2`], {
      cwd: root,
    });
  }
  git(
    [
      'restore',
      '--no-recurse-submodules',
      `--source=${hidden.sha}`,
      '--worktree',
      '--',
      ...(hidden.pathspecs ?? [':/']),
    ],
    { cwd: root },
  );
  const untracked = untrackedPathsOf(hidden.sha, root);
  if (untracked.length > 0) {
    gitOverPaths(['restore', `--source=${hidden.sha}^3`, '--worktree'], untracked, root);
  }
};

/**
 * Defines one restore of a hidden stash: the `git restore` arguments and the paths it writes.
 */
interface HiddenRestore {
  readonly args: readonly string[];
  readonly paths: readonly string[];
}

/**
 * Lists the restores that put a hidden stash's changes back, each with the paths it writes, in the
 * order they run.
 *
 * At a push the index restore comes first, because a partly staged file's staged half exists only
 * in the stash's second parent, the commit `git stash` records the index in.
 */
const hiddenRestoresOf = (
  hidden: HiddenChanges,
  { keepIndex, root }: RestoreOptions,
): HiddenRestore[] => [
  {
    args: [
      'restore',
      '--no-recurse-submodules',
      `--source=${hidden.sha}^2`,
      '--staged',
      '--worktree',
    ],
    paths: keepIndex ? [] : diffTreePathsOf([`${hidden.sha}^1`, `${hidden.sha}^2`], root),
  },
  {
    args: ['restore', '--no-recurse-submodules', `--source=${hidden.sha}`, '--worktree'],
    paths: diffTreePathsOf([`${hidden.sha}^2`, hidden.sha], root),
  },
  {
    args: ['restore', `--source=${hidden.sha}^3`, '--worktree'],
    paths: untrackedPathsOf(hidden.sha, root),
  },
];

interface MovedRestoreOptions extends RestoreOptions {
  readonly moved: ReadonlySet<string>;
}

const restoreHidden = (
  hidden: HiddenChanges,
  { keepIndex, moved, root }: MovedRestoreOptions,
): HiddenRestore[] => {
  if (moved.size === 0) {
    writeHidden(hidden, { keepIndex, root });
    return [];
  }
  return hiddenRestoresOf(hidden, { keepIndex, root }).flatMap(({ args, paths }) => {
    const restored = paths.filter(path => !moved.has(path));
    const kept = paths.filter(path => moved.has(path));
    if (restored.length > 0) {
      gitOverPaths(args, restored, root);
    }
    return kept.length > 0 ? [{ args, paths: kept }] : [];
  });
};

const recoveryCommandOf = ({ args, paths }: HiddenRestore): string =>
  `\`git --literal-pathspecs ${args.join(' ')} -- ` +
  `${paths.map(path => shellQuote(path)).join(' ')}\``;

/**
 * Restores what {@link hideChanges} hid, then drops its stash wherever in the list it has moved to,
 * or restores every other path and keeps the stash where a path the restore would write changed
 * while the changes were hidden.
 *
 * The working tree is written from the stash's own trees rather than applied: an apply is a merge
 * of the stashed working tree over the index, and a file whose staged and unstaged edits share a
 * line conflicts, leaving the index unmerged and the commit refused with a stack trace, while a
 * line the unstaged edit reverted merges back to its staged content without a word.
 *
 * A restore git refuses partway keeps the stash too, and is reported with the recovery of the whole
 * stash, since whatever it wrote before it failed the stash still holds.
 *
 * @returns {null | string}
 *   The line naming the changed paths left in the stash and the command that recovers each, or
 *   naming the failure and how to restore the stash by hand, or naming a stash git would not drop,
 *   or null where the changes were restored and the stash dropped.
 */
export const restoreChanges = (
  hidden: HiddenChanges,
  { keepIndex, root }: RestoreOptions,
): null | string => {
  const recoveryOf = (): string =>
    `your hidden changes are safe in stash ${hidden.sha}: ` +
    `${restoreAdviceOf(hidden.sha, root, keepIndex ? 'commit' : 'push')}.`;

  let left: HiddenRestore[];
  /* One try over the whole restore, the check of what moved and the branch-state writes included,
     because a throw anywhere in it would otherwise escape with no line naming the stash. */
  try {
    const moved = new Set(movedSinceHiding(hidden, root));
    for (const { contents, path } of hidden.branchState) {
      writeFileSync(path, contents);
    }
    left = restoreHidden(hidden, { keepIndex, moved, root });
  } catch (error) {
    return `the hidden changes could not be restored (${messageOf(error)}); ${recoveryOf()}`;
  }
  if (left.length > 0) {
    return (
      `${[...new Set(left.flatMap(({ paths }) => paths))].join(', ')} changed while the checks ` +
      `ran, so they were left in stash ${hidden.sha} and every other hidden change was ` +
      `restored; recover them with ${left.map(recoveryCommandOf).join(', then ')}, then drop ` +
      'the stash.'
    );
  }
  return dropOrReport(root, hidden);
};

/**
 * Defines how {@link withHiddenChanges} hides changes and reports them.
 */
export interface HiddenChangesOptions {
  /**
   * A callback invoked with each line naming a stash the restore had to keep.
   */
  readonly notify: (line: string) => void;
  /**
   * The clock the stash's message records the time it was made from.
   */
  readonly now: () => number;
  /**
   * The pathspecs a commit limits its hide to, or `null` to hide the whole tree, which a push hides
   * whatever this holds.
   */
  readonly pathspecs: null | readonly string[];
  /**
   * The operation being checked: a commit keeps its staged changes in place, and a push hides them
   * too.
   */
  readonly trigger: GitTrigger;
}

/**
 * Runs a body with the changes the commit or the push does not carry hidden in a stash, and puts
 * them back once the body returns or throws, or once {@link restoreInterrupted} runs.
 *
 * A commit hides only the changes within `pathspecs` where it is given them, and a push hides every
 * change. A path changed while the body ran is left in the stash and every other one is restored,
 * and the line naming how to recover the paths left goes to `notify`.
 *
 * @returns {T} What the body returns.
 */
export const withHiddenChanges = <T,>(
  root: string,
  body: () => T,
  { notify, now, pathspecs, trigger }: HiddenChangesOptions,
): T => {
  const keepIndex = trigger === 'at-commit';
  const hidden = hideChanges({ keepIndex, now, pathspecs, root });
  if (hidden === null) {
    return body();
  }
  const restore = deferRestore(() => {
    const refusal = restoreChanges(hidden, { keepIndex, root });
    if (refusal !== null) {
      notify(refusal);
    }
  });
  try {
    return body();
  } finally {
    restore();
  }
};
