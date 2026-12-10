import { Lazy } from '@tooling/monorepo/model/base';

import type { RawChange } from '../git/index.mts';

import { altersWhatExists, entriesOf, git, gitOrNull, rawChangesOf } from '../git/index.mts';

/**
 * Defines the index modes of a regular file, the one kind of entry with content of its own for a
 * file check to judge: a symlink's content is its target, and a submodule's is another repository.
 */
const RegularFileModes = new Set(['100644', '100755']);

/**
 * Answers whether a staged change leaves a regular file whose content a file check judges: an
 * addition or a modification, a rename read as the addition of its new path.
 */
const isJudgedFile = ({ mode, status }: RawChange): boolean =>
  (status === 'A' || status === 'M') && RegularFileModes.has(mode);

/**
 * Models the commit being made, as the checks at a commit read it from the index.
 *
 * A commit concluding a merge is judged on the files it wrote itself: the other side's files carry
 * whatever its branch let through, and are that branch's to answer for.
 */
export class StagedCommit {
  /**
   * Whether the commit concludes a merge, which narrows {@link StagedCommit.files} to the files it
   * wrote itself.
   */
  public get concludesMerge(): boolean {
    return this.#mergeAuthored.value !== null;
  }

  /**
   * The staged regular files a file check judges, in the order the index lists them, one deleted
   * on disk since it was staged included.
   */
  public get files(): readonly string[] {
    return this.#files.value;
  }

  /**
   * The files among {@link StagedCommit.files} that also carry unstaged changes.
   */
  public get partlyStaged(): readonly string[] {
    return this.#partlyStaged.value;
  }

  /**
   * Every path the commit stages, a deletion and both sides of a rename included.
   */
  public get paths(): readonly string[] {
    return this.#staged.value.map(change => change.path);
  }

  /**
   * The paths among {@link StagedCommit.paths} the commit adds, deletes or swaps between a file and
   * a symlink, both sides of a rename included.
   */
  public get structuralPaths(): readonly string[] {
    return this.#staged.value.flatMap(change =>
      altersWhatExists(change.status) ? [change.path] : [],
    );
  }

  private readonly root: string;
  readonly #mergeAuthored = new Lazy((): null | ReadonlySet<string> =>
    gitOrNull(['rev-parse', '--verify', '--quiet', 'MERGE_HEAD'], { cwd: this.root }) === null
      ? null
      : new Set(
          entriesOf(
            git(['diff', '--cached', '--name-only', '-z', 'MERGE_HEAD'], { cwd: this.root }),
          ),
        ),
  );
  readonly #staged = new Lazy(() =>
    rawChangesOf(git(['diff', '--cached', '--raw', '-z', '--no-renames'], { cwd: this.root })),
  );
  readonly #files = new Lazy(() => {
    const authored = this.#mergeAuthored.value;
    return this.#staged.value.flatMap(change =>
      isJudgedFile(change) && (authored === null || authored.has(change.path)) ? [change.path] : [],
    );
  });
  readonly #partlyStaged = new Lazy(() => {
    if (this.#files.value.length === 0) {
      return [];
    }
    const unstaged = new Set(entriesOf(git(['diff', '--name-only', '-z'], { cwd: this.root })));
    return this.#files.value.filter(path => unstaged.has(path));
  });

  private constructor(root: string) {
    this.root = root;
  }

  /**
   * Builds the commit staged in the checkout at a root, reading nothing until a member is read.
   */
  public static at(root: string): StagedCommit {
    return new StagedCommit(root);
  }
}
