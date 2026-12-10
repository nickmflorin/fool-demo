import {
  chmodSync,
  constants,
  copyFileSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readlinkSync,
  renameSync,
  rmSync,
  symlinkSync,
  utimesSync,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';

/**
 * Defines the infix of the sibling a seeded path is copied into before it is renamed into place.
 *
 * A worktree resolves through whatever `node_modules` it finds, so a tree copied in place and cut
 * short by a hook's timeout looks installed and resolves nothing it had not reached yet. Copying
 * beside the target and renaming leaves the whole tree or none.
 */
const StagingInfix = '.seeding-';

export const isOccupied = (path: string): boolean =>
  lstatSync(path, { throwIfNoEntry: false }) !== undefined;

/**
 * Copies one entry of a tree, recording the failure of any entry beneath it and carrying on, so a
 * failed seed reports every entry it could not copy rather than only the first.
 *
 * A symlink is recreated as the same link rather than followed, which is what keeps the relative
 * workspace links inside `node_modules` pointing into the worktree's own packages.
 *
 * @param {string} source The entry to copy.
 * @param {string} target Where it goes, which must not exist yet.
 * @param {unknown[]} failures The failures recorded so far, appended to.
 */
const copyEntry = (source: string, target: string, failures: unknown[]): void => {
  const stats = lstatSync(source);
  if (stats.isSymbolicLink()) {
    symlinkSync(readlinkSync(source), target);
    return;
  }
  if (stats.isDirectory()) {
    mkdirSync(target);
    for (const name of readdirSync(source)) {
      copyChild(join(source, name), join(target, name), failures);
    }
    chmodSync(target, stats.mode & 0o7777);
  } else {
    copyFileSync(source, target, constants.COPYFILE_FICLONE);
  }
  utimesSync(target, stats.atime, stats.mtime);
};

const copyChild = (source: string, target: string, failures: unknown[]): void => {
  try {
    copyEntry(source, target, failures);
  } catch (error) {
    failures.push(error);
  }
};

/**
 * Copies a file or a tree to a path that does not exist yet, preserving modes, timestamps and
 * symlinks, and throws once the copy is done when any entry failed.
 */
export const copyTree = (source: string, target: string): void => {
  const failures: unknown[] = [];
  copyChild(source, target, failures);
  if (failures.length > 0) {
    throw new AggregateError(
      failures,
      `${failures.length} entries under ${source} could not be copied`,
    );
  }
};

/**
 * Copies a file or a tree into a sibling of its target and renames it into place, removing any
 * sibling an interrupted run left behind first.
 *
 * A copy that fails partway is discarded rather than renamed, so the target is either the whole
 * tree or absent, and a later run, which skips a target that exists, retries it.
 *
 * @param {string} source The file or directory to copy.
 * @param {string} target Where it goes, which must not exist yet.
 */
export const placeAtomically = (source: string, target: string): void => {
  const prefix = `${basename(target)}${StagingInfix}`;
  for (const name of readdirSync(dirname(target))) {
    if (name.startsWith(prefix)) {
      rmSync(join(dirname(target), name), { force: true, recursive: true });
    }
  }
  const staging = `${target}${StagingInfix}${String(process.pid)}`;
  try {
    copyTree(source, staging);
  } catch (error) {
    rmSync(staging, { force: true, recursive: true });
    throw error;
  }
  renameSync(staging, target);
};
