import { isBuiltin } from 'node:module';
import { join, matchesGlob, relative } from 'node:path';

import { trackedFiles } from '@tooling/github/git';
import { mergeBase } from '@tooling/github/git/changes';
import { toPosixPath } from '@tooling/lib/fs';
import type { IImportGraph } from '@tooling/monorepo/model';
import { Repository } from '@tooling/monorepo/model';
import type { IntegrationSuite } from '@tooling/testing/vitest/integration-inputs';
import { readIntegrationSuite } from '@tooling/testing/vitest/integration-inputs';

import { isWorkflowInput, workflowReachesIntegration } from './workflow-reach.mts';

/**
 * Defines the answers to whether a change reaches a workspace's integration suite.
 *
 * Undecided is kept apart from reached so the printout gives the reason, and both write
 * `reached=true`, so a failure to decide never skips a suite.
 */
export const IntegrationVerdict = Object.freeze({
  Reached: 'reached',
  Undecided: 'undecided',
  Unreached: 'unreached',
} as const);

export type IntegrationVerdict = (typeof IntegrationVerdict)[keyof typeof IntegrationVerdict];

/**
 * Defines the answer {@link integrationReachOf} gives: the changed files that reach the suite, the
 * reason the reach is undecided, or that nothing reaches it.
 */
export type IntegrationReach =
  | {
      readonly files: readonly [string, ...string[]];
      readonly reason?: never;
      readonly verdict: typeof IntegrationVerdict.Reached;
    }
  | {
      readonly files?: never;
      readonly reason: string;
      readonly verdict: typeof IntegrationVerdict.Undecided;
    }
  | {
      readonly files?: never;
      readonly reason?: never;
      readonly verdict: typeof IntegrationVerdict.Unreached;
    };

/**
 * Defines what a reach is decided for: the ref the change is measured from, and the workspace whose
 * integration suite it may reach.
 */
export interface IntegrationReachOptions {
  readonly base: string;
  readonly workspace: string;
}

const IntegrationConfigFile = 'vitest.integration.config.mts';

const DependencyInputs = ['package.json', '.yarnrc.yml', 'yarn.lock'];

interface SuiteFilesOptions {
  readonly directory: string;
  readonly tracked: readonly string[];
}

/**
 * Lists the suite's specs among the tracked files, which are what CI checks out.
 */
const specsOf = (suite: IntegrationSuite, { directory, tracked }: SuiteFilesOptions): string[] =>
  tracked.filter(file => {
    const local = file.slice(directory.length + 1);
    return (
      file.startsWith(`${directory}/`) &&
      suite.include.some(pattern => matchesGlob(local, pattern)) &&
      !suite.exclude.some(pattern => matchesGlob(local, pattern))
    );
  });

type MeasuredChange =
  | {
      readonly changed: readonly string[];
      readonly reason?: never;
      readonly tracked: readonly string[];
      readonly workflowReaches: boolean;
    }
  | {
      readonly changed?: never;
      readonly reason: string;
      readonly tracked?: never;
      readonly workflowReaches?: never;
    };

/**
 * Defines what a change is measured against: the ref it is measured from and the import graph the
 * reach follows.
 */
export interface IntegrationChangeOptions {
  readonly base: string;
  readonly graph: IImportGraph;
}

interface IntegrationChangeParts {
  readonly change: MeasuredChange;
  readonly graph: IImportGraph;
  readonly repository: Repository;
  readonly root: string;
}

/**
 * Owns the files a branch changed since its merge base, and decides which workspaces' integration
 * suites they reach.
 */
export class IntegrationChange {
  private readonly change: MeasuredChange;
  private readonly graph: IImportGraph;
  private readonly repository: Repository;
  private readonly root: string;

  private constructor({ change, graph, repository, root }: IntegrationChangeParts) {
    this.change = change;
    this.graph = graph;
    this.repository = repository;
    this.root = root;
  }

  /**
   * Measures the files changed since the merge base of a ref with HEAD.
   *
   * A blank ref, or one sharing no merge base with HEAD, yields a change that answers undecided for
   * every workspace.
   */
  public static measure(
    root: string,
    { base, graph }: IntegrationChangeOptions,
  ): IntegrationChange {
    const repository = Repository.at(root, { cwd: root });
    const parts = { graph, repository, root };
    if (base.trim() === '') {
      return new IntegrationChange({
        ...parts,
        change: { reason: 'no base ref was given, as on a forced run' },
      });
    }
    const since = mergeBase(root, base);
    if (since === null) {
      return new IntegrationChange({
        ...parts,
        change: { reason: `${base} shares no merge base with HEAD in this clone` },
      });
    }
    const changed = repository.changedFiles(since, { deletions: true, untracked: false });
    const workflowInputs = changed.filter(isWorkflowInput);
    return new IntegrationChange({
      ...parts,
      change: {
        changed,
        tracked: trackedFiles(root),
        workflowReaches:
          workflowInputs.length > 0 && workflowReachesIntegration(workflowInputs, { root, since }),
      },
    });
  }

  /**
   * Decides whether the measured change reaches a workspace's integration suite.
   *
   * The answer is undecided when the workspace is unknown, the change could not be measured, or the
   * suite imports what does not resolve.
   */
  public async reachOf(workspace: string): Promise<IntegrationReach> {
    const owner = this.repository.findWorkspace({ name: workspace });
    if (owner === null) {
      return {
        reason: `no workspace is named ${workspace}`,
        verdict: IntegrationVerdict.Undecided,
      };
    }
    if (this.change.reason !== undefined) {
      return { reason: this.change.reason, verdict: IntegrationVerdict.Undecided };
    }
    const suite = await readIntegrationSuite(join(owner.directory, IntegrationConfigFile));
    const closure = this.graph.closureOf([
      ...specsOf(suite, { directory: owner.path, tracked: this.change.tracked }),
      ...suite.inputs.map(input => toPosixPath(relative(this.root, input))),
    ]);
    const unresolved = closure.unresolved.filter(
      entry => !isBuiltin(entry.slice(entry.indexOf(':') + 1)),
    );
    if (unresolved.length > 0) {
      return {
        reason: `the suite imports what does not resolve: ${unresolved.join(', ')}`,
        verdict: IntegrationVerdict.Undecided,
      };
    }
    const trackedSet = new Set(this.change.tracked);
    const reached = [...closure.files].map(file => ({
      file,
      owner: this.repository.findWorkspace({ path: file })?.path,
    }));
    const untrackedOwners = [
      ...new Set(
        reached.flatMap(entry =>
          trackedSet.has(entry.file) || entry.owner === undefined ? [] : [entry.owner],
        ),
      ),
    ];
    const inputs = new Set([
      ...DependencyInputs,
      ...reached.flatMap(entry =>
        entry.owner === undefined ? [entry.file] : [entry.file, `${entry.owner}/package.json`],
      ),
    ]);
    const { workflowReaches } = this.change;
    const reaching = this.change.changed.filter(file =>
      isWorkflowInput(file)
        ? workflowReaches
        : inputs.has(file) || untrackedOwners.some(prefix => file.startsWith(`${prefix}/`)),
    );
    const first = reaching.at(0);
    return first === undefined
      ? { verdict: IntegrationVerdict.Unreached }
      : { files: [first, ...reaching.slice(1)], verdict: IntegrationVerdict.Reached };
  }
}

/**
 * Decides whether the files a branch changed since its merge base with a ref reach a workspace's
 * integration suite, through its specs' import closure and its declared inputs.
 *
 * What the closure cannot show is added to it:
 *
 * 1. **A file git does not track**: such a closure file, as a compiled `dist/` file is, widens the
 *    reach to its whole workspace directory, because a compiled dependency resolves into ignored
 *    output that never appears in a diff.
 * 2. **The manifests**: the root manifests and the manifest of every workspace the closure enters
 *    count as inputs, because the closure drops `node_modules` and sees no manifest, so a version,
 *    catalog or `exports` change would otherwise skip the suite.
 * 3. **Built-in modules**: a `node:` specifier is dropped from the unresolved ones, because the
 *    compiler reports it as unresolved.
 *
 * A changed workflow input, the CI workflow or a composite action, reaches the suite only where the
 * workflow's own reach does, and is never matched against the suite's declared inputs.
 *
 * A blank base leaves the reach undecided, so a forced run executes the suite. CI passes
 * `github.event.before`, which is empty on a `workflow_dispatch` or `merge_group` run, and
 * measuring from nothing there would diff `origin/main` against itself and skip the suite.
 */
export const integrationReachOf = async (
  root: string,
  { base, workspace }: IntegrationReachOptions,
): Promise<IntegrationReach> =>
  IntegrationChange.measure(root, {
    base,
    graph: Repository.at(root, { cwd: root }).imports,
  }).reachOf(workspace);
