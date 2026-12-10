import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  utimesSync,
} from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';

import type {
  HookSourceLocation,
  HookSourceSnapshotAnswer,
  HookSourceSnapshotOptions,
  IHeadSourceGit,
} from './types.mts';

import { HookSourcePaths, HookSourceRetentionMs } from '../../config/hook-fallback.mts';

interface HookSourcePlacement {
  readonly commit: string;
  readonly directory: string;
}

const removeTree = (path: string): void => {
  try {
    rmSync(path, { force: true, recursive: true });
  } catch (error) {
    process.stderr.write(`The hook source at ${path} could not be removed: ${String(error)}\n`);
  }
};

const touch = (path: string): void => {
  const now = new Date();
  try {
    utimesSync(path, now, now);
  } catch (error) {
    process.stderr.write(`The hook source at ${path} could not be touched: ${String(error)}\n`);
  }
};

/**
 * Owns the cached copies of the hook source extracted from a checkout's commits.
 */
export class HookSourceSnapshot {
  readonly #cacheRoot: string;
  readonly #git: IHeadSourceGit;
  readonly #root: string;

  private constructor({ cacheRoot, git, root }: HookSourceSnapshotOptions) {
    this.#cacheRoot = cacheRoot;
    this.#git = git;
    this.#root = root;
  }

  #extractionFailure({ commit, directory }: HookSourcePlacement): null | string {
    mkdirSync(this.#cacheRoot, { recursive: true });
    const partial = mkdtempSync(`${directory}-`);
    try {
      const extraction = this.#git.extract({ commit, into: partial, paths: HookSourcePaths });
      switch (extraction.kind) {
        case 'extracted':
          renameSync(partial, directory);
          return null;
        case 'unavailable':
          return extraction.reason;
      }
    } finally {
      removeTree(partial);
    }
  }

  #placementFailure(placement: HookSourcePlacement): null | string {
    try {
      return this.#extractionFailure(placement);
    } catch (error) {
      if (existsSync(placement.directory)) {
        process.stderr.write(`Another run placed the hook source first: ${String(error)}\n`);
        return null;
      }
      process.stderr.write(`The hook source could not be extracted: ${String(error)}\n`);
      return String(error);
    }
  }

  #removeExpired(commit: string): void {
    try {
      for (const entry of readdirSync(this.#cacheRoot, { withFileTypes: true })) {
        const path = join(this.#cacheRoot, entry.name);
        const stats = statSync(path, { throwIfNoEntry: false });
        if (
          entry.name !== commit &&
          stats !== undefined &&
          Date.now() - stats.mtimeMs > HookSourceRetentionMs
        ) {
          removeTree(path);
        }
      }
    } catch (error) {
      process.stderr.write(`The older hook sources could not be pruned: ${String(error)}\n`);
    }
  }

  public static at(options: HookSourceSnapshotOptions): HookSourceSnapshot {
    return new HookSourceSnapshot(options);
  }

  /**
   * Resolves a path of the checkout to the extracted file that stands in for it.
   *
   * @returns {null | string}
   *   The extracted file's path, or null where the path is outside the checkout's root, sits under
   *   `node_modules` or names no file in the extracted source.
   */
  public static fileIn({ directory, root }: HookSourceLocation, path: string): null | string {
    const within = relative(root, path);
    const segments = within.split(sep);
    if (isAbsolute(within) || segments.at(0) === '..' || segments.includes('node_modules')) {
      return null;
    }
    const file = join(directory, within);
    return statSync(file, { throwIfNoEntry: false })?.isFile() === true ? file : null;
  }

  /**
   * Resolves the hook source of the checkout's last commit, extracting it where the cache holds
   * none and then pruning the other cache entries unused for longer than
   * {@link HookSourceRetentionMs}.
   *
   * @returns {HookSourceSnapshotAnswer} The source's location, or why it is unavailable.
   */
  public ensure(): HookSourceSnapshotAnswer {
    const head = this.#git.headCommit();
    switch (head.kind) {
      case 'commit': {
        const directory = join(this.#cacheRoot, head.commit);
        const available = { directory, kind: 'available', root: this.#root } as const;
        if (existsSync(directory)) {
          touch(directory);
          return available;
        }
        const reason = this.#placementFailure({ commit: head.commit, directory });
        if (reason !== null && !existsSync(directory)) {
          return { kind: 'unavailable', reason };
        }
        this.#removeExpired(head.commit);
        return available;
      }
      case 'unavailable':
        return head;
    }
  }
}
