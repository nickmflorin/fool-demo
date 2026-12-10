import { isDocumentationPath } from '@tooling/github/affected';
import { altersWhatExists } from '@tooling/github/git';
import type { BlobReader, RevisionPath } from '@tooling/github/git/revisions';
import { isRootChangeInput } from '@tooling/monorepo/workspaces/root-changes';

import type { ChangeReach } from './change-content.mts';

import { digest } from '../../ledger.mts';

import { SymlinkMode } from './catalog.mts';
import { isReachNarrowable, reachOfChange } from './change-content.mts';
import { gitLines } from './checkout.mts';

/**
 * Defines one changed file and the two trees it is read across.
 */
export interface ChangeAt {
  readonly added: boolean;
  readonly base: string;
  readonly deleted: boolean;
  readonly path: string;
  readonly tree: string;
}

/**
 * Defines one path the branch changed, and how.
 */
export interface ChangedPath {
  readonly added: boolean;
  readonly deleted: boolean;
  readonly path: string;
  readonly symlink: boolean;
}

/**
 * Defines everything the diff between a base and a tree says about the paths that changed.
 */
export interface ChangeSet {
  readonly blobOf: (path: string) => string;
  readonly changed: readonly ChangedPath[];
  readonly diffDigest: string;
  readonly diffLineOf: ReadonlyMap<string, string>;
  readonly groupDiffDigest: (files: readonly string[]) => string;
  readonly present: readonly string[];
  /**
   * The paths the diff adds, deletes or swaps between a file and a symlink, the changes that alter
   * which files exist rather than what a file holds.
   */
  readonly structural: readonly string[];
}

/**
 * Defines the diff {@link readChangeSet} reads, and which of its paths count.
 */
export interface ChangeSetQuery {
  readonly base: string;
  /**
   * The paths the change set keeps, or every path the diff lists where absent.
   */
  readonly paths?: ReadonlySet<string>;
  readonly root: string;
  readonly tree: string;
}

/**
 * Lists the reads {@link reachOf} and the root-manifest classifier make of a change, so a plan can
 * fetch every changed file's two sides in one git call before weighing any of them.
 */
export const readsOf = ({ added, base, deleted, path, tree }: ChangeAt): RevisionPath[] => {
  if (isRootChangeInput(path)) {
    return [
      { path, revision: base },
      { path, revision: tree },
    ];
  }
  if (!isReachNarrowable(path)) {
    return [];
  }
  return [
    ...(added ? [] : [{ path, revision: base }]),
    ...(deleted ? [] : [{ path, revision: tree }]),
  ];
};

/**
 * Answers how far a change to one file reaches: no workspace, the one holding it, that one plus the
 * suites downstream of it, or that one and everything downstream.
 *
 * A comment-only edit compiles to the same program and runs the same tests, so nothing has anything
 * to re-verify, and a stylesheet or an image is read by a bundler and by no typecheck or suite, so
 * it stops at its owner. So does an edited Markdown file, whose reach is settled without either
 * blob being read.
 *
 * An application's build is the one workspace check the narrowing does not reach. A bundler
 * consumes the stylesheets and the function bodies a typecheck cannot see, so under `--build-apps`
 * every application downstream of a change that is not comment-only builds.
 *
 * Only the workspace selection narrows. Prettier, the lint delta and the spelling check read the
 * whole changed set, because each of those reads the text that moved whatever it compiles to.
 *
 * An extension nothing narrows has `full` reach without either blob being read, and so does a path
 * the branch added or deleted, so the direction this errs in is the one that runs the check.
 *
 * @param {ChangeAt} change The path, how it changed, and the two trees to compare it across.
 * @param {BlobReader} blobs The reader the two sides are read through.
 *
 * @returns {ChangeReach} The reach of the change.
 */
export const reachOf = (
  { added, base, deleted, path, tree }: ChangeAt,
  blobs: BlobReader,
): ChangeReach => {
  if (isDocumentationPath(path) && !added && !deleted) {
    return 'owner-only';
  }
  return isReachNarrowable(path)
    ? reachOfChange({
        after: deleted ? null : blobs.read(tree, path),
        before: added ? null : blobs.read(base, path),
        path,
      })
    : 'full';
};

/**
 * Reads the diff between the base and the tree, kept to the query's paths where it names them, into
 * the digests and lookups a plan fingerprints its checks with.
 */
export const readChangeSet = ({ base, paths, root, tree }: ChangeSetQuery): ChangeSet => {
  const treeLines = gitLines(root, ['diff-tree', '-r', '--no-renames', base, tree]);
  const diffLines =
    paths === undefined
      ? treeLines
      : treeLines.filter(line => {
          const path = line.split('\t').at(1);
          return path !== undefined && paths.has(path);
        });

  const changed = diffLines.map(line => ({
    added: line.split('\t')[0].endsWith(' A'),
    deleted: line.split('\t')[0].endsWith(' D'),
    path: line.split('\t')[1],
    symlink: line.split('\t')[0].split(' ')[1] === SymlinkMode,
  }));

  /**
   * Defines each changed path's `diff-tree -r` line.
   *
   * A line carries the blob hash beside the path, so one line is that file's content as far as a
   * fingerprint is concerned, and keeping the lines by path lets a check digest the files it
   * actually reads rather than the whole diff.
   */
  const diffLineOf = new Map(diffLines.map(line => [line.split('\t')[1], line]));
  return {
    blobOf: path => diffLineOf.get(path)?.split('\t').at(0)?.split(' ').at(3) ?? 'absent',
    changed,
    diffDigest: digest(diffLines),
    diffLineOf,
    groupDiffDigest: files =>
      digest([...files].sort().map(file => diffLineOf.get(file) ?? `${file}:absent`)),
    present: changed.filter(entry => !entry.deleted && !entry.symlink).map(entry => entry.path),
    structural: diffLines.flatMap(line => {
      const fields = line.split('\t');
      const status = fields.at(0)?.split(' ').at(-1);
      const path = fields.at(1);
      return status !== undefined && path !== undefined && altersWhatExists(status) ? [path] : [];
    }),
  };
};
