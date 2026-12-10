import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

import { DateTime } from 'luxon';
import { toPosixPath } from '@tooling/lib/fs';
import { Lazy } from '@tooling/monorepo/model/base';

import { changedFiles, gitOrNull } from '../git/index.mts';
import { objectsAtRevision } from '../git/revisions.mts';

import { checkoutRootOf, commonGitDirOf, GitdirPattern } from './roots.mts';

const HeadRefPattern = /^ref:\s*refs\/heads\/(.+?)\s*$/m;

/**
 * Defines the branch a HEAD file names under git's reftable ref backend.
 *
 * That backend writes `ref: refs/heads/.invalid` into every HEAD file whatever branch the checkout
 * is on, so a HEAD naming this branch is a placeholder, and the real branch is available only from
 * git.
 */
const ReftableHeadStubBranch = '.invalid';

const BranchRefPrefixes = ['refs/heads/', 'refs/remotes/origin/', 'refs/remotes/'] as const;

const fileTextOf = (path: string): string =>
  statSync(path, { throwIfNoEntry: false })?.isFile() === true ? readFileSync(path, 'utf8') : '';

const readableFileTextOf = (path: string): null | string => {
  try {
    return fileTextOf(path);
  } catch (error) {
    process.stderr.write(`Could not read ${path}: ${String(error)}\n`);
    return null;
  }
};

const BinaryDiffPattern = /^Binary files /m;

const gitBlobIdOf = (text: string): string =>
  createHash('sha1')
    .update(`blob ${Buffer.byteLength(text)}\u0000`)
    .update(text)
    .digest('hex');

const addedFileDiffOf = (path: string, text: string): string => {
  if (text === '' || text.includes('\0')) {
    return '';
  }
  const lines = text.replace(/\n$/, '').split('\n');
  return [
    '--- /dev/null',
    `+++ b/${path}`,
    `@@ -0,0 +1,${lines.length} @@`,
    ...lines.map(line => `+${line}`),
  ].join('\n');
};

/**
 * Models one checkout of the repository, the primary one or a linked worktree, by its root, which
 * also reads the blob ids and the diffs of its files.
 */
export class Checkout {
  public readonly root: string;

  /**
   * The branch the checkout is on, or null on a detached HEAD.
   *
   * The branch is read from the checkout's HEAD file wherever that file names one, because
   * `git rev-parse` honors `GIT_DIR` and `GIT_WORK_TREE`, and so answers for another tree in a
   * process a git hook started.
   *
   * Under git's reftable ref backend the HEAD file holds only a placeholder, so git is asked
   * instead, from the checkout's root. That call still inherits both variables, so inside a git
   * hook's process it can answer for another tree.
   */
  public get branch(): null | string {
    return this.#branch.value;
  }

  /**
   * The git directory every checkout of the clone shares, or null where it cannot be read.
   */
  public get commonGitDir(): null | string {
    return this.#commonGitDir.value;
  }

  /**
   * The author time of the HEAD commit, in UTC, or null where git cannot report a valid one.
   *
   * Git stamps a rebased or amended commit with a new committer time and keeps its author time, so
   * the author time moves only when a new commit is made.
   */
  public get headAuthoredAt(): DateTime | null {
    return this.#headAuthoredAt.value;
  }

  /**
   * Whether the checkout is the clone's primary one, whose `.git` is a directory rather than a
   * linked worktree's file.
   */
  public get isPrimary(): boolean {
    return this.#isPrimary.value;
  }

  /**
   * The branch a bare `git push` from the checkout targets, its push target or else its upstream,
   * or null where neither is configured.
   */
  public get upstream(): null | string {
    return this.#upstream.value;
  }
  readonly #isPrimary = new Lazy(
    () => statSync(join(this.root, '.git'), { throwIfNoEntry: false })?.isDirectory() === true,
  );
  readonly #ownGitDir = new Lazy((): null | string => {
    if (this.#isPrimary.value) {
      return join(this.root, '.git');
    }
    const target = GitdirPattern.exec(fileTextOf(join(this.root, '.git')))?.at(1);
    return target === undefined ? null : resolve(this.root, target);
  });
  readonly #branch = new Lazy((): null | string => {
    const gitDir = this.#ownGitDir.value;
    if (gitDir === null) {
      return null;
    }
    const parsed = HeadRefPattern.exec(fileTextOf(join(gitDir, 'HEAD')))?.at(1) ?? null;
    return parsed === ReftableHeadStubBranch
      ? (gitOrNull(['symbolic-ref', '--short', '-q', 'HEAD'], { cwd: this.root })?.trim() ?? null)
      : parsed;
  });
  readonly #commonGitDir = new Lazy(() => commonGitDirOf(this.root));
  readonly #headAuthoredAt = new Lazy((): DateTime | null => {
    const authoredAt = DateTime.fromISO(
      gitOrNull(['log', '-1', '--format=%aI'], { cwd: this.root })?.trim() ?? '',
      { zone: 'utc' },
    );
    return authoredAt.isValid ? authoredAt : null;
  });
  readonly #upstream = new Lazy(
    () =>
      (
        gitOrNull(['rev-parse', '--abbrev-ref', '@{push}'], { cwd: this.root }) ??
        gitOrNull(['rev-parse', '--abbrev-ref', '@{upstream}'], { cwd: this.root })
      )?.trim() ?? null,
  );

  private constructor(root: string) {
    this.root = root;
  }

  /**
   * Builds the checkout rooted at a path, without checking that the path is a checkout's root.
   */
  public static at(root: string): Checkout {
    return new Checkout(root);
  }

  /**
   * Finds the checkout containing a path, or returns null where the path lies in none.
   */
  public static containing(path: string): Checkout | null {
    const root = checkoutRootOf(path);
    return root === null ? null : new Checkout(root);
  }

  /**
   * Reads the blob id of each path that a run judges: the index's at a commit and the working
   * tree's otherwise.
   *
   * A staged path missing from the index falls back to the hash of its working-tree file, so its
   * key still exists, and a path with no file is left out.
   */
  public blobsOf(
    relativePaths: readonly string[],
    { staged }: { readonly staged: boolean },
  ): ReadonlyMap<string, string> {
    const indexed = staged
      ? objectsAtRevision(relativePaths, { cwd: this.root, revision: '' })
      : new Map<string, string>();
    return new Map(
      relativePaths.flatMap(relativePath => {
        const blob = indexed.get(relativePath) ?? this.#workingBlobOf(relativePath);
        return blob === null ? [] : [[relativePath, blob] as const];
      }),
    );
  }

  /**
   * Resolves a branch name to the full ref it matches, a local branch first, then a branch on
   * `origin`, then a branch on any other remote, or returns null where none matches.
   *
   * A branch on `origin` comes ahead of the other remotes so that the one ref returned also says
   * whether `git checkout` of the name creates a local branch, with no further git call.
   */
  public branchRefOf(name: string): null | string {
    return (
      BranchRefPrefixes.map(prefix => `${prefix}${name}`).find(
        ref => gitOrNull(['rev-parse', '--verify', '--quiet', ref], { cwd: this.root }) !== null,
      ) ?? null
    );
  }

  /**
   * Lists the files that differ from the base, untracked files included, sorted and without
   * duplicates.
   *
   * A renamed file is listed as its deleted old path and its added new path, because rename
   * detection is off.
   */
  public changedSince(base: string): string[] {
    /* cspell:disable-next-line */
    return changedFiles(this.root, { diffFilter: 'ACMD', since: base });
  }

  /**
   * Reads a file's unified diff of the working tree against HEAD, or null where git fails or an
   * untracked file cannot be read.
   *
   * An empty string means the file has no change or is binary, and an untracked file comes back
   * whole, as added lines.
   */
  public diffOf(relativePath: string): null | string {
    const listed = gitOrNull(['ls-files', '--', relativePath], { cwd: this.root });
    if (listed === null) {
      return null;
    }
    if (listed.trim() === '') {
      const text = readableFileTextOf(join(this.root, relativePath));
      return text === null ? null : addedFileDiffOf(relativePath, text);
    }
    const diff = gitOrNull(['diff', 'HEAD', '--no-renames', '--unified=3', '--', relativePath], {
      cwd: this.root,
    });
    if (diff === null) {
      return null;
    }
    return BinaryDiffPattern.test(diff) ? '' : diff;
  }

  /**
   * Reads the blob id each path has at `HEAD`, a path absent there left out.
   *
   * Dismissals and verdict keys are pinned to `HEAD`'s blob, so a dismissal lapses once the file is
   * committed.
   */
  public headBlobsOf(relativePaths: readonly string[]): ReadonlyMap<string, string> {
    return objectsAtRevision(relativePaths, { cwd: this.root, revision: 'HEAD' });
  }

  /**
   * Reports whether another checkout, or the checkout rooted at a path, belongs to the same clone.
   */
  public isSameRepositoryAs(other: Checkout | string): boolean {
    const target = typeof other === 'string' ? Checkout.at(other) : other;
    return this.commonGitDir !== null && this.commonGitDir === target.commonGitDir;
  }

  /**
   * Reports whether a name is a local branch, a remote-tracking branch, or a branch on `origin`.
   */
  public namesBranch(name: string): boolean {
    return this.branchRefOf(name) !== null;
  }

  /**
   * Resolves a path to its form relative to the checkout's root, `/`-separated on every platform.
   */
  public relativePathOf(absolutePath: string): string {
    return toPosixPath(relative(this.root, absolutePath));
  }

  #workingBlobOf(relativePath: string): null | string {
    const path = join(this.root, relativePath);
    return statSync(path, { throwIfNoEntry: false })?.isFile() === true
      ? gitBlobIdOf(readFileSync(path, 'utf8'))
      : null;
  }
}
