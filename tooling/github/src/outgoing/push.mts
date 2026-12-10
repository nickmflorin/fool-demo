import { Lazy } from '@tooling/monorepo/model/base';

import { altersWhatExists, git, linesOf, rawChangesOf, resolveCommit } from '../git/index.mts';

interface PushedRef {
  readonly local: string;
  /**
   * The local ref the push sends, as the developer named it.
   */
  readonly ref: string;
  readonly remote: string;
  /**
   * The ref the push updates on the remote, such as `refs/heads/feat/roster`.
   */
  readonly remoteRef: string;
}

/**
 * Reads the ref lines git hands the pre-push hook into the local and remote refs and shas of each
 * ref whose local side names a commit, leaving out a deleted branch, whose local sha is all zeros.
 */
const pushedRefsOf = (refs: string): PushedRef[] =>
  refs
    .split('\n')
    .map(line => line.trim().split(/\s+/))
    .flatMap(fields => {
      const local = fields.at(1) ?? '';
      const remote = fields.at(3) ?? '';
      const remoteRef = fields.at(2) ?? '';
      /* istanbul ignore next -- `split` yields at least one field, so the fallback is never
         reached; it narrows `at()` without a cast. Permanent. */
      const ref = fields.at(0) ?? '';
      return /[^0]/.test(local) ? [{ local, ref, remote, remoteRef }] : [];
    });

const BranchRefPrefix = 'refs/heads/';

/**
 * Defines the push {@link OutgoingPush.of} reads.
 */
export interface OutgoingPushOptions {
  /**
   * The ref lines git hands the pre-push hook on stdin, empty where nothing is pushed.
   */
  readonly refs: string;
}

/**
 * Models what a push sends that the checks run over the working tree can judge, read from the ref
 * lines git hands the pre-push hook, a deleted branch, which sends nothing, left out.
 *
 * A pushed path is every path the pushed range touches, and where the remote tip is new or a commit
 * never fetched here, every path the pushed commits carry that no remote has.
 */
export class OutgoingPush {
  /**
   * The remote branches the pushed refs behind {@link OutgoingPush.commits} update, such as
   * `feat/roster`, each of which may have a pull request.
   */
  public get branches(): readonly string[] {
    return this.#carried.value.flatMap(({ remoteRef }) =>
      remoteRef.startsWith(BranchRefPrefix) ? [remoteRef.slice(BranchRefPrefix.length)] : [],
    );
  }

  /**
   * The local commits of the pushed refs whose tip carries HEAD's tree, the one tree a check run
   * over the working tree sees.
   */
  public get commits(): readonly string[] {
    return this.#carried.value.map(({ local }) => local);
  }

  /**
   * The pushed refs whose tip carries another tree, by the name the developer pushed them under.
   */
  public get elsewhere(): readonly string[] {
    return this.#judged.value.flatMap(({ entry, isHead }) => (isHead ? [] : [entry.ref]));
  }

  /**
   * Every path the refs behind {@link OutgoingPush.commits} send, a deletion and both sides of a
   * rename included.
   */
  public get paths(): readonly string[] {
    return [...new Set(this.#changes.value.map(change => change.path))];
  }

  /**
   * The paths among {@link OutgoingPush.paths} a pushed commit adds, deletes or swaps between a
   * file and a symlink, both sides of a rename included.
   */
  public get structuralPaths(): readonly string[] {
    return [
      ...new Set(
        this.#changes.value.flatMap(change =>
          altersWhatExists(change.status) ? [change.path] : [],
        ),
      ),
    ];
  }

  private readonly refs: string;
  private readonly root: string;
  readonly #judged = new Lazy(() => {
    const pushed = pushedRefsOf(this.refs);
    if (pushed.length === 0) {
      return [];
    }
    const trees = linesOf(
      git(['rev-parse', 'HEAD^{tree}', ...pushed.map(({ local }) => `${local}^{tree}`)], {
        cwd: this.root,
      }),
    );
    const head = trees.at(0);
    return pushed.map((entry, index) => ({ entry, isHead: trees.at(index + 1) === head }));
  });
  readonly #carried = new Lazy(() =>
    this.#judged.value.flatMap(({ entry, isHead }) => (isHead ? [entry] : [])),
  );
  readonly #changes = new Lazy(() =>
    this.#carried.value.flatMap(({ local, remote }) => {
      const range = this.isLocalCommit(remote)
        ? [`${remote}..${local}`]
        : [local, '--not', '--remotes'];
      return rawChangesOf(
        git(['log', '--raw', '-z', '--no-renames', '--pretty=format:', ...range], {
          cwd: this.root,
        }),
      );
    }),
  );

  private constructor(root: string, refs: string) {
    this.root = root;
    this.refs = refs;
  }

  /**
   * Builds the push the ref lines describe from the checkout at a root, reading nothing until a
   * member is read.
   */
  public static of(root: string, { refs }: OutgoingPushOptions): OutgoingPush {
    return new OutgoingPush(root, refs);
  }

  /**
   * Answers whether this checkout holds the commit a remote sha names, which a force push over
   * commits never fetched here does not.
   */
  private isLocalCommit(sha: string): boolean {
    return /[^0]/.test(sha) && resolveCommit(sha, { cwd: this.root }) !== null;
  }
}
