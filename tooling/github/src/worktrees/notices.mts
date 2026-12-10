import { lstatSync, readFileSync, readlinkSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { ManagedWorktreesPrefix } from '@tooling/monorepo/config/paths';

import { mainCheckoutOf } from '../checkouts/index.mts';

import { classifiedWorktrees } from './list.mts';

const readBytes = (path: string): Buffer | null => {
  try {
    return readFileSync(path);
  } catch {
    return null;
  }
};

/**
 * Composes the report for a worktree whose `node_modules` cannot be trusted as it stands.
 *
 * @returns {null | string}
 *   The report for whichever of the three faults is present, or null in the primary checkout and in
 *   a worktree that needs nothing.
 */
export const dependencyNotice = (root: string): null | string => {
  const main = mainCheckoutOf(root);
  if (main === null) {
    return null;
  }
  const modules = join(root, 'node_modules');
  if (lstatSync(modules, { throwIfNoEntry: false })?.isSymbolicLink() === true) {
    return `This worktree's node_modules is a symlink, not a tree of its own. It points at:
  ${readlinkSync(modules)}

The workspace links inside it are relative, so @ui/base and its siblings resolve to the
packages/ of whatever checkout the link points at rather than this one — this worktree is compiling
the shared libraries from another branch's source.

Replace it with a real tree: 'rm node_modules' here, then
'node tooling/github/src/worktrees/scripts/setup-worktree/exec.mts' to clone one from ${main}. If
worktrees keep arriving this way, a 'worktree.symlinkDirectories' entry naming 'node_modules' is
what creates them.
The committed .claude/settings.json no longer carries one, so look in .claude/settings.local.json
and in your user settings.`;
  }
  if (statSync(modules, { throwIfNoEntry: false })?.isDirectory() !== true) {
    return `This worktree has no node_modules, so nothing in it runs — Prettier, ESLint and tsc are
all absent, and the post-edit formatting hook fails open silently rather than reporting that it
skipped a file.

Run 'node tooling/github/src/worktrees/scripts/setup-worktree/exec.mts --install' here before
making changes. It clones node_modules and the rest of the gitignored artifacts from the primary
checkout at ${main}, then runs 'yarn install' over the clone to bring it to what this branch
declares. A plain 'yarn install' writes a full dependency tree of its own instead, and the seed that
follows it skips node_modules because one already exists.`;
  }
  const here = readBytes(join(root, 'yarn.lock'));
  const primary = readBytes(join(main, 'yarn.lock'));
  if (here === null || primary === null || here.equals(primary)) {
    return null;
  }
  return `This worktree's yarn.lock differs from the primary checkout's, and its node_modules was
cloned from that primary — so the installed dependency graph is not the one this branch declares.

Run 'yarn install' here. It applies the difference rather than reinstalling, so it is far cheaper
than the first install in a fresh checkout.`;
};

/**
 * Defines how many merged worktrees a clone holds before the session start names the prune.
 */
export const MergedWorktreeNoticeThreshold = 10;

/**
 * Composes the report for a clone holding enough merged worktrees to be worth pruning.
 *
 * The count reads local refs only, so it reflects the remote as of the last `git fetch --prune`
 * rather than as it stands: asking the remote would put a network round trip in front of every
 * session.
 *
 * @returns {null | string} The report, or null where git cannot answer or too few have merged.
 */
export const mergedWorktreeNotice = (root: string): null | string => {
  const merged = classifiedWorktrees(root)?.filter(entry => entry.verdict === 'merged');
  if (merged === undefined || merged.length < MergedWorktreeNoticeThreshold) {
    return null;
  }
  const count = String(merged.length);
  return `${count} worktrees under ${ManagedWorktreesPrefix} belong to branches that have
merged, and each one is a full checkout still holding disk. Run 'yarn worktrees:prune' from the
primary checkout to list them, then 'yarn worktrees:prune --remove' to remove every one holding
nothing a removal would lose.`;
};
