import {
  constants,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readlinkSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { messageOf } from '@larder/node-lib/errors';
import type { Result } from '@tooling/lib/errors';

import type {
  IScratchWorktreeGit,
  ScratchWorktreeMakeOptions,
  ScratchWorktreeRun,
} from './types.mts';

import {
  ModulesDirectoryName,
  PackageManifestFileName,
  ScopedPackagePrefix,
  ScratchWorktreePrefix,
  ScratchWorktreeSource,
  ScratchWorktreeStep,
  TrailingSlash,
  TypeScriptBuildInfoSuffix,
} from './constants.mts';
import { ScratchWorktreeFailedError } from './errors.mts';

const failureOf = (step: ScratchWorktreeStep, error: unknown): ScratchWorktreeFailedError =>
  new ScratchWorktreeFailedError({ cause: error, detail: messageOf(error), step });

/**
 * Mirrors a checkout's `node_modules` directory into a scratch worktree, a symlink copied as it is
 * and every other package linked by its absolute path.
 *
 * Yarn's node-modules linker writes a workspace's link as a relative symlink, so a copied link
 * resolves to the scratch worktree's own sources, while a link to the whole directory would resolve
 * it into the live checkout. An external package is linked rather than installed, because an
 * install takes minutes.
 */
const mirrorModules = (source: string, target: string): void => {
  mkdirSync(target, { recursive: true });
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    const from = join(source, entry.name);
    const to = join(target, entry.name);
    if (entry.isSymbolicLink()) {
      symlinkSync(readlinkSync(from), to);
    } else if (entry.isDirectory() && entry.name.startsWith(ScopedPackagePrefix)) {
      mirrorModules(from, to);
    } else {
      symlinkSync(from, to);
    }
  }
};

const commitOf = (
  git: IScratchWorktreeGit,
  source: ScratchWorktreeSource,
): Result<string, Error> => {
  switch (source) {
    case ScratchWorktreeSource.Head:
      return git.getCommitId('HEAD');
    case ScratchWorktreeSource.Index: {
      const tree = git.writeIndexTree();
      if (tree.error !== undefined) {
        return tree;
      }
      return git.commitTree({ parent: 'HEAD', tree: tree.data });
    }
  }
};

/**
 * Owns a detached worktree of a checkout, made for one run of a body at `HEAD` or at a commit of
 * the index's tree that no ref points at, and removed once the body returns.
 */
export class ScratchWorktree {
  readonly #git: IScratchWorktreeGit;
  readonly #path: string;

  private constructor(git: IScratchWorktreeGit, path: string) {
    this.#git = git;
    this.#path = path;
  }

  private static make({
    checkoutRoot,
    directory,
    git,
    source,
  }: ScratchWorktreeMakeOptions): Result<ScratchWorktree, ScratchWorktreeFailedError> {
    const commit = commitOf(git, source);
    if (commit.error !== undefined) {
      return { error: failureOf(ScratchWorktreeStep.Make, commit.error) };
    }
    let path: string;
    try {
      mkdirSync(directory, { recursive: true });
      path = mkdtempSync(join(directory, ScratchWorktreePrefix));
    } catch (error) {
      return { error: failureOf(ScratchWorktreeStep.Make, error) };
    }
    const added = git.addDetachedWorktree({ commit: commit.data, path });
    if (added.error !== undefined) {
      rmSync(path, { force: true, recursive: true });
      return { error: failureOf(ScratchWorktreeStep.Make, added.error) };
    }
    const worktree = new ScratchWorktree(git, path);
    const linked = worktree.#linkIgnored(checkoutRoot);
    if (linked.error !== undefined) {
      worktree.#remove();
      return linked;
    }
    return { data: worktree };
  }

  #isWorkspaceBuildOutput(entry: string): boolean {
    const parent = dirname(join(this.#path, entry));
    return (
      TrailingSlash.test(entry) &&
      parent !== this.#path &&
      existsSync(join(parent, PackageManifestFileName))
    );
  }

  /**
   * Places each entry the checkout's git ignores into the worktree, wherever the worktree holds
   * nothing at that path.
   *
   * A fresh worktree holds none of the checkout's gitignored build output, such as a library's
   * `dist/`, the React Router typegen output and `.yarn/install-state.gz`, without which Yarn
   * refuses to run a script.
   */
  #linkIgnored(checkoutRoot: string): Result<true, ScratchWorktreeFailedError> {
    const entries = this.#git.getIgnoredEntries();
    if (entries.error !== undefined) {
      return { error: failureOf(ScratchWorktreeStep.Make, entries.error) };
    }
    try {
      for (const entry of entries.data) {
        this.#placeIgnored(entry, { checkoutRoot });
      }
    } catch (error) {
      return { error: failureOf(ScratchWorktreeStep.Make, error) };
    }
    return { data: true };
  }

  #placeIgnored(
    entry: string,
    { checkoutRoot }: Pick<ScratchWorktreeMakeOptions, 'checkoutRoot'>,
  ): void {
    const relative = entry.replace(TrailingSlash, '');
    if (relative.endsWith(TypeScriptBuildInfoSuffix)) {
      return;
    }
    const target = join(this.#path, relative);
    if (lstatSync(target, { throwIfNoEntry: false }) !== undefined) {
      return;
    }
    mkdirSync(dirname(target), { recursive: true });
    const source = join(checkoutRoot, relative);
    if (basename(relative) === ModulesDirectoryName) {
      mirrorModules(source, target);
    } else if (this.#isWorkspaceBuildOutput(entry)) {
      cpSync(source, target, {
        mode: constants.COPYFILE_FICLONE,
        recursive: true,
        verbatimSymlinks: true,
      });
    } else {
      symlinkSync(source, target);
    }
  }

  #remove(): Result<true, ScratchWorktreeFailedError> {
    const removed = this.#git.removeWorktreeForcibly(this.#path);
    try {
      rmSync(this.#path, { force: true, recursive: true });
    } catch (error) {
      return { error: failureOf(ScratchWorktreeStep.Remove, error) };
    }
    if (removed.error !== undefined) {
      return { error: failureOf(ScratchWorktreeStep.Remove, removed.error) };
    }
    return { data: true };
  }

  /**
   * Runs a body in a scratch worktree, and removes the worktree once the body returns or throws.
   *
   * @returns {Result<ScratchWorktreeRun<T>, ScratchWorktreeFailedError>}
   *   What the body returned, with the failure to remove the worktree, or the failure that kept the
   *   worktree from being made.
   */
  public static runIn<T>(
    options: ScratchWorktreeMakeOptions,
    body: (path: string) => T,
  ): Result<ScratchWorktreeRun<T>, ScratchWorktreeFailedError> {
    const made = ScratchWorktree.make(options);
    if (made.error !== undefined) {
      return made;
    }
    let result: T;
    try {
      result = body(made.data.#path);
    } catch (error) {
      made.data.#remove();
      throw error;
    }
    const { error } = made.data.#remove();
    return { data: { removalFailure: error ?? null, result } };
  }
}
