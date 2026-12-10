import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';

import { git, gitOrNull, linesOf } from '../git/runner.mts';

/**
 * Defines the shape of a linked worktree's `.git` file: a `gitdir:` line naming the directory git
 * keeps that worktree's administrative files in, under the main checkout's `.git/worktrees/`.
 */
export const GitdirPattern = /^gitdir:\s*(.+?)\s*$/m;

/**
 * Returns the root of the git checkout containing a path, or null when no enclosing checkout
 * exists.
 *
 * The walk stops at the nearest ancestor holding a `.git` entry (a directory in an ordinary
 * checkout, a file in a linked worktree), so a path inside a worktree that is itself nested under
 * another checkout (the `.claude/worktrees/` layout) resolves to the worktree rather than to the
 * checkout around it. Resolution is pure filesystem inspection rather than `git rev-parse`, because
 * rev-parse honors `GIT_DIR` and `GIT_WORK_TREE` from the environment and answers for the wrong
 * tree when a caller inherits them, as a process spawned under a real git hook does.
 *
 * @param {string} startPath The path to resolve: a file or a directory, absolute or cwd-relative.
 *
 * @returns {null|string} The absolute checkout root, or null when nothing above the path is one.
 */
export const checkoutRootOf = (startPath: string): null | string => {
  let current = resolve(startPath);
  let parent = dirname(current);
  while (parent !== current) {
    if (existsSync(join(current, '.git'))) {
      return current;
    }
    current = parent;
    parent = dirname(current);
  }
  return null;
};

/**
 * Returns the root of the work tree git resolves for a directory.
 *
 * Unlike {@link checkoutRootOf} this asks git, so it honors `GIT_DIR` and `GIT_WORK_TREE`, which is
 * the answer a command about to run git in that directory will act on.
 *
 * @param {string} cwd The directory to resolve from.
 *
 * @throws {CommandError} If the directory is not inside a work tree git can read.
 *
 * @returns {string} The absolute path of the work tree's root.
 */
export const workTreeRootOf = (cwd: string): string =>
  git(['rev-parse', '--show-toplevel'], { cwd }).trim();

/**
 * Returns the root of the work tree git resolves for a directory, or null where
 * {@link workTreeRootOf} would throw.
 *
 * Git prints the root with every symbolic link resolved (`/private/var` for `/var` on macOS), so
 * two callers that both take their root from here compare equal, where a root taken from a working
 * directory would not.
 *
 * @param {string} cwd The directory to resolve from.
 *
 * @returns {null | string} The absolute path of the work tree's root, or null.
 */
export const workTreeRootOrNull = (cwd: string): null | string =>
  gitOrNull(['rev-parse', '--show-toplevel'], { cwd })?.trimEnd() ?? null;

/**
 * Returns the `.git` directory a checkout ultimately shares (its own for an ordinary clone, the
 * main checkout's for a linked worktree), or null when the root is not a checkout this can read.
 *
 * The shared path makes the value comparable across checkouts, and it is resolved through symlinks
 * so two spellings of one clone compare equal.
 *
 * @param {string} checkoutRoot The checkout root, as {@link checkoutRootOf} returns it.
 *
 * @returns {null|string} The shared `.git` directory, or null where it cannot be established.
 */
export const commonGitDirOf = (checkoutRoot: string): null | string => {
  const gitPath = join(checkoutRoot, '.git');
  try {
    if (statSync(gitPath).isDirectory()) {
      return realpathSync(gitPath);
    }
    const target = GitdirPattern.exec(readFileSync(gitPath, 'utf8'))?.at(1);
    if (target === undefined) {
      return null;
    }
    const gitdir = isAbsolute(target) ? target : resolve(checkoutRoot, target);
    if (basename(dirname(gitdir)) !== 'worktrees') {
      return null;
    }
    return realpathSync(dirname(dirname(gitdir)));
  } catch {
    return null;
  }
};

const SharedGitDirs = new Map<string, null | string>();

/**
 * Returns the {@link commonGitDirOf} answer for a checkout root, read once per root for the life of
 * the process.
 *
 * @param {string} home The checkout root, as {@link checkoutRootOf} returns it.
 *
 * @returns {null|string} The shared `.git` directory, or null where it cannot be established.
 */
export const sharedGitDirOf = (home: string): null | string => {
  const cached = SharedGitDirs.get(home);
  if (cached !== undefined) {
    return cached;
  }
  const shared = commonGitDirOf(home);
  SharedGitDirs.set(home, shared);
  return shared;
};

/**
 * Defines the suffix a linked worktree's `.git` file carries, ahead of the worktree's own name.
 */
const WorktreeGitdirSegment = '/.git/worktrees/';

const readText = (path: string): string => {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return '';
  }
};

const primaryOfGitDirectory = (gitDirectory: string): null | string => {
  const commonDirectory = readText(join(gitDirectory, 'commondir')).trim();
  if (commonDirectory !== '') {
    return dirname(resolve(gitDirectory, commonDirectory));
  }
  const segment = gitDirectory.lastIndexOf(WorktreeGitdirSegment);
  return segment === -1 ? null : gitDirectory.slice(0, segment);
};

/**
 * Resolves the primary checkout a linked worktree was created from.
 *
 * @param {string} root The checkout the session is working in.
 *
 * @returns {null | string} The primary's root, or null where `root` is not a linked worktree.
 */
export const mainCheckoutOf = (root: string): null | string => {
  const marker = join(root, '.git');
  if (statSync(marker, { throwIfNoEntry: false })?.isFile() !== true) {
    return null;
  }
  const pointer = /^gitdir:\s*(.+)$/m.exec(readText(marker))?.at(1)?.trim();
  if (pointer === undefined) {
    return null;
  }
  const main = primaryOfGitDirectory(resolve(root, pointer));
  return main !== null && statSync(main, { throwIfNoEntry: false })?.isDirectory() === true
    ? main
    : null;
};

/**
 * Filters candidate roots to the checkouts of one clone, resolved through symlinks, keeping the
 * order they were given and the first spelling of each.
 *
 * A candidate that vanished or turned unreadable between the existence check and the resolve is
 * dropped rather than raised: every caller is a fail-open Stop hook, where a throw ends the check
 * with a hook error on every turn, and one unreadable root is worth less than the whole sweep.
 *
 * @param {readonly string[]} candidates The roots to consider, in the order they are kept.
 * @param {string} repositoryRoot A checkout of the clone a candidate has to belong to.
 *
 * @returns {string[]} The qualifying roots, resolved through symlinks and deduplicated.
 */
export const checkoutsWithin = (
  candidates: readonly string[],
  repositoryRoot: string,
): string[] => {
  const common = commonGitDirOf(repositoryRoot);
  if (common === null) {
    return [];
  }
  return [
    ...new Set(
      candidates.flatMap(root => {
        try {
          return existsSync(root) && common === commonGitDirOf(root) ? [realpathSync(root)] : [];
        } catch {
          return [];
        }
      }),
    ),
  ];
};

/**
 * Lists the files a checkout's working tree changes touch: tracked files that differ from HEAD plus
 * untracked files, existing ones only, so a deletion never reaches a caller.
 *
 * @param {string} root The absolute root of the checkout whose changes are listed.
 *
 * @returns {string[]} Paths relative to `root`.
 */
export const changedFiles = (root: string): string[] => {
  const files = [
    ...linesOf(gitOrNull(['diff', '--name-only', 'HEAD'], { cwd: root })),
    ...linesOf(gitOrNull(['ls-files', '--others', '--exclude-standard'], { cwd: root })),
  ];
  return [...new Set(files)].filter(file => existsSync(join(root, file)));
};
