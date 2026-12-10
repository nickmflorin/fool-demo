import { isDocumentationPath } from '@tooling/github/affected';
import { affectedWorkspaces, suiteReadersOf } from '@tooling/github/affected/reach';
import type { IWorkspace } from '@tooling/monorepo/model';
import { isRootChangeInput, rootChangeReach } from '@tooling/monorepo/workspaces/root-changes';

import type { ChangeReach } from './change-content.mts';
import type { PlanFacts, PlanFactsQuery } from './plan-facts.mts';

import { CommandPrefix } from './catalog.mts';
import { reachOf } from './change-set.mts';
import { readPlanFacts } from './plan-facts.mts';

/**
 * Defines the widening of a plan to every workspace by a root change that moves resolution.
 *
 * Such a change selects every workspace for typecheck, while the suites it alone reaches are left
 * to CI, which runs every suite in full: running them all locally costs about a CI run's time.
 */
export interface RootWidening {
  /**
   * The workspaces no change but the widening one reaches.
   */
  readonly onlyReached: ReadonlySet<string>;
  /**
   * The root files whose change moves what every workspace resolves.
   */
  readonly paths: readonly string[];
}

/**
 * Defines which workspaces a change reaches, and which of them each check family plans.
 */
export interface WorkspaceSelection {
  readonly affected: ReadonlySet<string>;
  readonly affectedList: readonly IWorkspace[];
  readonly bundleAffected: ReadonlySet<string>;
  readonly bundleList: readonly IWorkspace[];
  readonly changedPaths: readonly string[];
  /**
   * The changed library files another workspace owns that reach the named workspace.
   */
  readonly dependencyPathsOf: (name: string) => string[];
  readonly includedOnly: ReadonlySet<string>;
  readonly narrowedRoots: readonly string[];
  readonly pathsReaching: (reach: ChangeReach) => string[];
  readonly programAffected: ReadonlySet<string>;
  readonly reachedByChange: ReadonlySet<string>;
  /**
   * The widening a root change that moves resolution makes, or null where no such change was made.
   */
  readonly rootWidening: null | RootWidening;
}

/**
 * Selects the workspaces a change reaches: those whose program it enters, those downstream whose
 * suites read it, and those an `--include` names whatever the change touched.
 *
 * A changed file is traced differently by its kind:
 *
 * 1. **A compiled library's file**: it enters the dependents whose import graph reaches the
 *    declaration its build emitted for it, because those consumers import the build output.
 * 2. **A compiled file with no emitted file on disk**: it enters every dependent the manifests
 *    name.
 * 3. **A deleted file**: it enters every dependent the manifests name, because no import resolves
 *    to it any longer, though an importer left behind is exactly what the typecheck has to catch.
 * 4. **A root manifest change that moves resolution**: it enters every workspace's program.
 *
 * A spec is outside all four, and it enters its owner alone.
 */
export const selectWorkspaces = ({
  base,
  blobs,
  changes,
  graph,
  included,
  options,
  repository,
  sources,
  tree,
}: PlanFacts): WorkspaceSelection => {
  const ownerOf = (path: string): IWorkspace | null => repository.findWorkspace({ path });
  const reaches = Map.groupBy(changes.changed, entry => reachOf({ ...entry, base, tree }, blobs));

  const pathsReaching = (reach: ChangeReach): string[] =>
    (reaches.get(reach) ?? []).map(entry => entry.path);

  const ownersOf = (paths: readonly string[]): string[] =>
    paths.flatMap(path => ownerOf(path)?.name ?? []);

  const deletedPaths = new Set(
    changes.changed.flatMap(entry => (entry.deleted ? [entry.path] : [])),
  );

  /**
   * Resolves the paths a dependent's imports reach a changed file through, which for a compiled
   * library are the declarations its build emitted, or null where none is on disk.
   *
   * A dependent's imports resolve to the build's `.d.ts` files and nothing maps them back to the
   * source. A missing emitted file means the assumption that `tsc` mirrors `src/` has failed, so
   * null sends the path to every dependent the manifests name, which is the safe answer.
   */
  const reachedPathsOf = (owner: IWorkspace, path: string): null | string[] => {
    if (!owner.isCompiled) {
      return [path];
    }

    const emitted = (owner.emitsOf(path) ?? []).flatMap(layout =>
      layout.exists ? [layout.declaration] : [],
    );
    return emitted.length === 0 ? null : emitted;
  };

  const importers = (paths: readonly string[]): Set<string> =>
    new Set(
      paths.flatMap(path => {
        const owner = ownerOf(path);
        const dependents = [...affectedWorkspaces([path], graph)];

        const reachedPaths =
          owner === null || deletedPaths.has(path) ? null : reachedPathsOf(owner, path);
        return owner === null || reachedPaths === null
          ? dependents
          : dependents.filter(name => {
              const workspace = repository.findWorkspace({ name });
              return (
                name === owner.name ||
                (workspace !== null &&
                  reachedPaths.some(reachedPath => sources.reaches(workspace.path, reachedPath)))
              );
            });
      }),
    );

  const reached = (paths: readonly string[]): Set<string> =>
    new Set([...importers(paths), ...suiteReadersOf(paths)]);

  /**
   * Defines the root manifests the change touched, which go to the classifier rather than to
   * {@link affectedWorkspaces}.
   *
   * The {@link affectedWorkspaces} helper reads any change to a root manifest as reaching every
   * workspace. That reading is right when a dependency moved and wrong for a workspace rename or a
   * root script edit. Keeping the two apart leaves `@tooling/github/affected/reach` meaning exactly
   * one thing for CI and the git hooks.
   */
  const rootChanges = pathsReaching('full').filter(isRootChangeInput);

  const widenedBy = rootChanges.filter(
    path =>
      rootChangeReach({
        after: blobs.read(tree, path),
        before: blobs.read(base, path),
        path,
      }) === 'all',
  );

  const ordinaryProgramAffected = new Set([
    ...importers(pathsReaching('full').filter(path => !isRootChangeInput(path))),
    ...ownersOf(pathsReaching('runtime')),
    ...ownersOf(pathsReaching('owner-only')),
  ]);

  const programAffected =
    options.all === true || widenedBy.length > 0
      ? new Set(repository.workspaces.map(workspace => workspace.name))
      : ordinaryProgramAffected;

  /**
   * Defines the workspaces the change reaches beyond their own program. A hook edit selects the
   * `@tooling/agents` suite through the suite readers, and no typecheck, since no workspace's
   * program holds the hook. An owner-only change, a Markdown edit under `.claude/` among them,
   * selects the suite readers the same way.
   */
  const reachedBeyondProgram = [
    ...reached([
      ...pathsReaching('runtime'),
      ...pathsReaching('full').filter(path => !isRootChangeInput(path)),
    ]),
    ...suiteReadersOf(pathsReaching('owner-only')),
  ];

  const affected = new Set([...programAffected, ...reachedBeyondProgram]);

  const ordinaryAffected = new Set([...ordinaryProgramAffected, ...reachedBeyondProgram]);

  /**
   * Defines the workspaces whose application builds a change reaches. A stylesheet or an image is
   * imported through bundler resolution the import graph does not follow, so an owner-only change
   * reaches every dependent the manifests name. A Markdown file is left out of that walk, because
   * no bundler imports one.
   */
  const bundleAffected = new Set([
    ...affected,
    ...affectedWorkspaces(
      pathsReaching('owner-only').filter(path => !isDocumentationPath(path)),
      graph,
    ),
  ]);

  const includedOnly = new Set(
    [...included].flatMap(id => {
      const name = id.slice(id.indexOf(':') + 1);
      return !id.startsWith(CommandPrefix) &&
        repository.findWorkspace({ name }) !== null &&
        !affected.has(name)
        ? [name]
        : [];
    }),
  );

  const changedPaths = changes.changed.map(entry => entry.path);

  const ownerOnlyPaths = new Set([
    ...pathsReaching('none'),
    ...pathsReaching('owner-only').filter(isDocumentationPath),
  ]);

  const importersByPath = new Map(
    [
      ...pathsReaching('runtime'),
      ...pathsReaching('full').filter(path => !isRootChangeInput(path)),
    ].flatMap((path): [string, Set<string>][] =>
      ownerOf(path) === null ? [] : [[path, importers([path])]],
    ),
  );
  return {
    affected,
    affectedList: [...new Set([...affected, ...includedOnly])]
      .sort()
      .flatMap(name => repository.findWorkspace({ name }) ?? []),
    bundleAffected,
    bundleList: [...new Set([...bundleAffected, ...includedOnly])]
      .sort()
      .flatMap(name => repository.findWorkspace({ name }) ?? []),
    changedPaths,
    dependencyPathsOf: name =>
      [...importersByPath].flatMap(([path, importerNames]) =>
        importerNames.has(name) && ownerOf(path)?.name !== name ? [path] : [],
      ),
    includedOnly,
    narrowedRoots: rootChanges.filter(path => !widenedBy.includes(path)),
    pathsReaching,
    programAffected,
    reachedByChange: new Set([
      ...reached(changedPaths.filter(path => !ownerOnlyPaths.has(path))),
      ...ownersOf([...ownerOnlyPaths]),
      ...suiteReadersOf([...ownerOnlyPaths]),
    ]),
    rootWidening:
      widenedBy.length === 0
        ? null
        : {
            onlyReached: new Set([...affected].filter(name => !ordinaryAffected.has(name))),
            paths: widenedBy,
          },
  };
};

/**
 * Lists the workspaces a checkout's change reaches, as a plan selects them, for a caller outside
 * the skill that needs the set and not the plan.
 *
 * @returns {string[]} The workspace names, sorted.
 */
export const reachedWorkspacesAt = (query: PlanFactsQuery): string[] =>
  [...selectWorkspaces(readPlanFacts(query)).reachedByChange].sort();
