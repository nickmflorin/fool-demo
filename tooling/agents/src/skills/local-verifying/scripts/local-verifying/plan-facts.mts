import type { Graph } from '@tooling/github/affected';
import { readGraph } from '@tooling/github/affected';
import { branchOwnPathsSince } from '@tooling/github/git/changes';
import type { BlobReader } from '@tooling/github/git/revisions';
import { createBlobReader, resolveCommit } from '@tooling/github/git/revisions';
import { gitOrNull } from '@tooling/github/git/runner';
import { snapshotTree } from '@tooling/github/git/trees';
import { RootInputs } from '@tooling/monorepo/config/local-verifying';
import type { IImportGraph, IRepository, ISourceReach } from '@tooling/monorepo/model';
import { Repository } from '@tooling/monorepo/model';
import { isRootChangeInput } from '@tooling/monorepo/workspaces/root-changes';

import type { ChangeSet } from './change-set.mts';
import type { Options } from './types.mts';

import { readChangeSet, readsOf } from './change-set.mts';
import { gitLines, resolveBase } from './checkout.mts';
import { unrecognizedIncludes } from './includes.mts';

/**
 * Defines what a plan reads from the checkout before it decides anything.
 */
export interface PlanFacts {
  readonly base: string;
  readonly blobs: BlobReader;
  readonly changes: ChangeSet;
  readonly graph: Graph;
  readonly imports: IImportGraph;
  readonly included: ReadonlySet<string>;
  readonly options: Options;
  readonly repository: IRepository;
  readonly root: string;
  /**
   * The files each workspace's own sources and specs reach through their imports.
   */
  readonly sources: ISourceReach;
  readonly tree: string;
}

export interface PlanFactsQuery {
  readonly options: Options;
  readonly root: string;
}

interface SinceQuery {
  readonly root: string;
  readonly since: string;
}

/**
 * Resolves the `--since` point to the commit a plan measures from in place of the merge base, and
 * refuses one that is not an ancestor of `HEAD`.
 *
 * A since point off this branch's history would plan commits that are not the branch's.
 */
const resolveSince = ({ root, since }: SinceQuery): string => {
  const commit = resolveCommit(since, { cwd: root });
  if (commit === null) {
    throw new Error(`--since ${since} names no commit.`);
  }
  if (gitOrNull(['merge-base', '--is-ancestor', commit, 'HEAD'], { cwd: root }) === null) {
    throw new Error(
      `--since ${since} is not an ancestor of HEAD, so the commits since it are not this branch's.`,
    );
  }
  return commit;
};

/**
 * Reads the checkout a plan is made over, and refuses an `--include` that names no check the plan
 * could produce.
 *
 * Under `--since`, the change set holds only the paths the branch's own commits changed after that
 * point and the paths its uncommitted work changes. Where git cannot list those commits, as where
 * the ref the branch is measured against does not resolve, it holds every path the diff from the
 * point lists.
 */
export const readPlanFacts = ({ options, root }: PlanFactsQuery): PlanFacts => {
  const included = new Set(options.include ?? []);

  const base =
    options.since === undefined
      ? resolveBase(root, options.base)
      : resolveSince({ root, since: options.since });

  const tree = snapshotTree(root, { source: options.index === true ? 'index' : 'working-tree' });
  const paths =
    options.since === undefined ? null : branchOwnPathsSince(root, { since: base, tree });
  const changes = readChangeSet({ base, root, tree, ...(paths === null ? {} : { paths }) });
  const graph = readGraph();
  const repository = Repository.at(root);
  const unrecognized = unrecognizedIncludes([...included], repository);
  if (unrecognized.length > 0) {
    throw new Error(
      `--include names no check this plan can produce: ${unrecognized.join(', ')}. An id is ` +
        '`cmd:<command>`, a static, suite or root-scope id, or `<family>:<workspace>` for a ' +
        "workspace carrying that family's script — an application build is `bundle:<ws>`. A " +
        'command never runs the Playwright e2e suite or a `test:integration` suite: local ' +
        'verification leaves both to CI',
    );
  }
  const blobs = createBlobReader(root);
  blobs.prefetch([
    ...changes.changed.flatMap(entry => readsOf({ ...entry, base, tree })),
    ...RootInputs.filter(isRootChangeInput).map(path => ({ path, revision: tree })),
  ]);
  return {
    base,
    blobs,
    changes,
    graph,
    imports: repository.imports,
    included,
    options,
    repository,
    root,
    sources: repository.sourceReach(directory =>
      gitLines(root, ['ls-files', '--cached', '--others', '--exclude-standard', '--', directory]),
    ),
    tree,
  };
};
