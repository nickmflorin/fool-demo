/**
 * Fences a worktree's module resolution at the directory every worktree shares.
 *
 * Worktrees sit under `.claude/worktrees/`, inside the primary checkout, and Node, TypeScript, Vite
 * and Jest resolve a bare specifier by walking every ancestor `node_modules`. A specifier a
 * worktree's own tree cannot resolve therefore resolves from the primary's, often at another
 * version, while CI, which has no ancestor tree, fails on it. Claude Code fixes the location, so
 * the walk is stopped rather than moved: `.claude/worktrees/node_modules` sits on every worktree's
 * walk before the primary's tree, and a stand-in there fails the lookup the way CI does.
 *
 * Only Node builtins and relative paths are imported, because resolving a package by name is the
 * lookup this module fences.
 */
import { existsSync, readdirSync, readFileSync, rmdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import type { Dirent } from 'node:fs';

import { field } from '../../../../lib/src/claude-hooks.mts';
import { ManagedWorktreesPrefix } from '../../../../monorepo/src/config/worktrees.mts';

import { untypedSubpaths } from './declarations.mts';
import { reportFence } from './report.mts';
import { FenceFormat, manifestOf, writeStandIn } from './stand-ins.mts';

export interface FenceChange {
  readonly added: readonly string[];
  readonly removed: readonly string[];
}

export const fenceRootOf = (mainRoot: string): string =>
  join(mainRoot, ManagedWorktreesPrefix, 'node_modules');

const entriesOf = (directory: string): Dirent[] =>
  existsSync(directory) ? readdirSync(directory, { withFileTypes: true }) : [];

const textOrNull = (path: string): null | string =>
  existsSync(path) ? readFileSync(path, 'utf8') : null;

const namesUnder = (modules: string, keeps: (entry: Dirent) => boolean): string[] =>
  entriesOf(modules).flatMap(entry => {
    if (entry.name.startsWith('@') && entry.isDirectory()) {
      return entriesOf(join(modules, entry.name))
        .filter(keeps)
        .map(child => `${entry.name}/${child.name}`);
    }
    return keeps(entry) ? [entry.name] : [];
  });

/**
 * Lists the packages the fence stands in for: every package in the primary checkout's root
 * `node_modules`, its workspace links included, except yarn's own dot entries.
 *
 * A workspace link resolves into the primary's `tooling/` and `packages/`, on whatever branch the
 * primary sits, so a worktree that reached one would run another branch's source rather than fail.
 *
 * @returns {string[]} The package names, scoped ones with their scope, sorted.
 */
export const fencedNames = (mainRoot: string): string[] =>
  namesUnder(join(mainRoot, 'node_modules'), entry => !entry.name.startsWith('.')).sort();

const StagingName = /(?:^|\/)\.staging-.+-(?<pid>\d+)$/;

/**
 * Checks whether a process is running.
 *
 * A signal-0 probe of a process another user owns fails with `EPERM`, which still proves that the
 * process exists.
 */
const isRunning = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ESRCH') {
      return false;
    }
    /* istanbul ignore if -- a signal-0 probe fails only with ESRCH or EPERM, so no fixture reaches
       this. Permanent by design. */
    if (!(error instanceof Error && 'code' in error && error.code === 'EPERM')) {
      throw error;
    }
  }
  return true;
};

const isLiveStaging = (name: string): boolean => {
  const pid = StagingName.exec(name)?.groups?.pid;
  return pid !== undefined && isRunning(Number(pid));
};

const pruneEmptyScopes = (fenceRoot: string): void => {
  for (const entry of entriesOf(fenceRoot)) {
    const path = join(fenceRoot, entry.name);
    if (entry.name.startsWith('@') && entry.isDirectory() && entriesOf(path).length === 0) {
      rmdirSync(path);
    }
  }
};

/**
 * Parses a fence entry's manifest, or null where it has none or holds no complete JSON.
 *
 * A run killed while writing a staging directory leaves its manifest cut short, and the leftover is
 * read like any other entry until a reconciliation removes it.
 */
const manifestOrNull = (path: string): unknown => {
  const text = textOrNull(path);
  if (text === null) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    reportFence(`The fence reads ${path} as unstamped, because it is not complete JSON.`, error);
    return null;
  }
};

/**
 * Reads the format a fence entry was written in, 0 for one with no stamp: a stand-in an earlier
 * version wrote, one an interrupted run left without its manifest or with a truncated one, or a
 * staging directory.
 */
const writtenFormatOf = (fenceRoot: string, name: string): number => {
  const format = field(manifestOrNull(join(fenceRoot, name, 'package.json')), 'fenceFormat');
  return typeof format === 'number' ? format : 0;
};

/**
 * Writes a stand-in for each package in the primary checkout's `node_modules` whose stand-in is
 * missing or differs from what this format writes, leaving one a later format wrote.
 *
 * Yarn's linker creates a package's directory and then fills it file by file, so while the
 * primary's install is still linking a package can be present without its manifest. Such a package
 * is skipped until a reconciliation sees it whole, since read as it stands it would be written as
 * fully typed.
 */
const writeStaleStandIns = (mainRoot: string): string[] => {
  const fenceRoot = fenceRootOf(mainRoot);
  const stale = fencedNames(mainRoot)
    .filter(name => existsSync(join(mainRoot, 'node_modules', name, 'package.json')))
    .map(name => ({
      manifest: manifestOf(name, untypedSubpaths(join(mainRoot, 'node_modules', name))),
      name,
    }))
    .filter(
      ({ manifest, name }) =>
        textOrNull(join(fenceRoot, name, 'package.json')) !== manifest &&
        writtenFormatOf(fenceRoot, name) <= FenceFormat,
    );
  return stale.flatMap(({ manifest, name }) =>
    writeStandIn(fenceRoot, name, manifest) ? [name] : [],
  );
};

/**
 * Brings the fence in line with the primary checkout's `node_modules`, adding a stand-in for each
 * package it lacks and removing every entry the primary no longer has, including a staging
 * directory an interrupted run left behind but not one whose writer is still running.
 *
 * Only the primary's own install removes, because it alone runs once the primary's tree is whole: a
 * worktree's install can run while the primary's is still linking, when a package missing for a
 * moment would lose its stand-in, so a worktree calls {@link extendFence} instead.
 */
export const reconcileFence = (mainRoot: string): FenceChange => {
  const fenceRoot = fenceRootOf(mainRoot);
  const kept = new Set(fencedNames(mainRoot));
  const removed = namesUnder(fenceRoot, () => true).filter(
    name =>
      !kept.has(name) && !isLiveStaging(name) && writtenFormatOf(fenceRoot, name) <= FenceFormat,
  );
  for (const name of removed) {
    rmSync(join(fenceRoot, name), { force: true, recursive: true });
  }
  pruneEmptyScopes(fenceRoot);
  return { added: writeStaleStandIns(mainRoot), removed };
};

/**
 * Adds and rewrites stand-ins as {@link reconcileFence} does, and removes nothing.
 *
 * A worktree's install calls this function, so the fence follows the packages the primary holds and
 * the format the worktree's branch writes without waiting for the primary's next install. A
 * stand-in left for a package the primary has dropped fails the lookup as the absent package would.
 */
export const extendFence = (mainRoot: string): FenceChange => ({
  added: writeStaleStandIns(mainRoot),
  removed: [],
});
