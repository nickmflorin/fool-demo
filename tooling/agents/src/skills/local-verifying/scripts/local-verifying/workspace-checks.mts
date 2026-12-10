import { topologicalOrder } from '@tooling/github/affected';
import { suiteReadersOf } from '@tooling/github/affected/reach';
import type { CommandSpec } from '@tooling/lib/shell';
import { shellCommand, shellQuote } from '@tooling/lib/shell';
import { CheckFamily, SuiteInputs } from '@tooling/monorepo/config/local-verifying';
import { Paths } from '@tooling/monorepo/config/paths';
import { WorkspaceId } from '@tooling/monorepo/config/workspaces';
import type { IWorkspace } from '@tooling/monorepo/model';

import type { SuiteWorkspace } from './catalog.mts';
import type { CoverageDecision, UnheldReach, WorkspaceHolding } from './run-scope.mts';
import type { Check, PlanKit } from './types.mts';

import { testReporterOf } from '../../failed-specs.mts';

import { hasSuiteScript, WorkspaceFamilyReach } from './catalog.mts';
import { CoverageMode, coverageModeOf, DependencyReach, WorkspaceHold } from './run-scope.mts';
import { LeftToCiPart } from './types.mts';

/**
 * Defines what a workspace check runs.
 */
export type WorkspaceRun =
  | { readonly command: string; readonly script?: never; readonly suffix?: never }
  | { readonly command?: never; readonly script: string; readonly suffix?: string };

export type WorkspaceCheckOf = (
  family: CheckFamily,
  workspace: IWorkspace,
  run: WorkspaceRun,
) => Check;

/**
 * Defines how far each workspace's suite is measured, which a plan reports beside its checks.
 */
export interface TestCoverage {
  readonly coverageModeIn: (workspace: IWorkspace) => CoverageDecision;
  /**
   * The changed library files another workspace owns that reach the workspace, suite inputs aside,
   * which its related run is handed.
   *
   * A deleted file among them, or one whose mapped emitted file is missing on disk, leaves to CI
   * instead a workspace that holds no change of its own and whose suite reads no change as an
   * input.
   */
  readonly dependencyChangesIn: (workspace: IWorkspace) => readonly string[];
  /**
   * The way the workspace is reached through its changed dependencies, which decides whether its
   * delta run is handed them as dependency files.
   *
   * A workspace that edits its own file and also depends on a changed library still runs the specs
   * that import only the library, which its own changed files would never select.
   */
  readonly dependencyReachIn: (workspace: IWorkspace) => DependencyReach;
  /**
   * The changed suite inputs whose change reaches a workspace.
   */
  readonly movedTestInputs: readonly string[];
  readonly ownedChanges: ReadonlyMap<string, readonly { readonly path: string }[]>;
  /**
   * The reason a workspace's related run cannot follow its changed dependencies, which the report
   * names beside each workspace it leaves to CI, or null where the run can follow them.
   */
  readonly relatedFallbackIn: (workspace: IWorkspace) => null | string;
  /**
   * The parts of a workspace's scoped or related run left to CI, each naming a change every
   * workspace reads and the effect it has, or none where no such change reaches the workspace.
   */
  readonly rootCausePartsIn: (workspace: IWorkspace) => readonly string[];
  /**
   * The part of a workspace's scoped run left to CI that names the changed paths its suite reads as
   * inputs, or none where its suite reads no changed path.
   */
  readonly suiteReadPartsIn: (workspace: IWorkspace) => readonly string[];
}

export interface PlannedBuilds {
  readonly buildOrder: readonly string[];
  readonly builds: readonly Check[];
}

/**
 * Creates the factory of a plan's workspace checks, each running a workspace script or a ready
 * command and fingerprinted over its workspace's closure.
 */
export const createWorkspaceCheckOf =
  ({ fingerprints, revalidators }: PlanKit): WorkspaceCheckOf =>
  (family, workspace, run) => {
    const command = run.command ?? `${workspace.runCommand(run.script)}${run.suffix ?? ''}`;
    return {
      command,
      directory: workspace.path,
      family,
      fingerprint: fingerprints.closureDigest({ command, name: workspace.name }),
      id: `${family}:${workspace.name}`,
      requires: fingerprints.compiledDependencies(workspace.name).map(name => `build:${name}`),
      ...(family === CheckFamily.Test || family === CheckFamily.Typecheck
        ? { revalidate: revalidators.revalidatorFor({ command, family, workspace }) }
        : {}),
    };
  };

/**
 * Decides how far each workspace's suite is measured: over the change it holds, over the specs
 * reaching a changed dependency, in full, left to CI, or not at all. A suite that holds no change
 * of its own is left to CI where a changed dependency file was deleted or its mapped emitted file
 * is missing on disk, or where a change every workspace reads is all that reaches it. Where such a
 * change reaches a workspace whose suite still runs scoped or related, the change's effect on the
 * workspace's other specs is left to CI beside that run.
 *
 * A compiled library path with no emit mapping, such as a manifest, a tsconfig or a non-TypeScript
 * asset, gives related-test selection nothing to follow, so it is no missing emit and never leaves
 * a whole suite to CI.
 *
 * A workspace whose suite reads the change as an input is never left to CI. It runs its whole suite
 * unless it holds a change of its own, which narrows it to a scoped run over that change and leaves
 * the specs reading the changed paths to CI.
 */
export const testCoverageOf = ({
  facts: { changes, included, options, repository },
  selection,
}: PlanKit): TestCoverage => {
  const reachingPaths = new Set([
    ...selection.pathsReaching('full'),
    ...selection.pathsReaching('runtime'),
    ...selection.pathsReaching('owner-only'),
  ]);

  const ownedChanges = Map.groupBy(
    changes.changed.filter(entry => !entry.symlink && reachingPaths.has(entry.path)),
    entry => repository.findWorkspace({ path: entry.path })?.name ?? '',
  );

  const isSuiteInput = (path: string): boolean => SuiteInputs.some(input => input === path);

  const movedTestInputs = [...reachingPaths].filter(isSuiteInput);

  const deletedPaths = new Set(
    changes.changed.filter(entry => entry.deleted).map(entry => entry.path),
  );

  const suiteReaders = new Set(suiteReadersOf(selection.changedPaths));

  const isEmitted = (path: string): boolean => {
    const owner = repository.findWorkspace({ path });
    return owner?.isCompiled !== true || (owner.emitsOf(path)?.some(emit => emit.exists) ?? true);
  };

  const hasNoEmitMapping = (path: string): boolean => {
    const owner = repository.findWorkspace({ path });
    return owner?.isCompiled === true && owner.emitsOf(path) === null;
  };

  const reachingDependencyPathsIn = (workspace: IWorkspace): readonly string[] =>
    selection.affected.has(workspace.name) ? selection.dependencyPathsOf(workspace.name) : [];

  const dependencyChangesIn = (workspace: IWorkspace): readonly string[] =>
    reachingDependencyPathsIn(workspace).filter(path => !isSuiteInput(path));

  const rootCausePartsIn = (workspace: IWorkspace): readonly string[] => {
    const suiteInputs = reachingDependencyPathsIn(workspace).filter(isSuiteInput);
    return [
      ...(selection.rootWidening === null
        ? []
        : [
            `the effect of ${selection.rootWidening.paths.join(', ')}, which moves what every ` +
              'workspace resolves',
          ]),
      ...(suiteInputs.length === 0
        ? []
        : [`the effect of ${suiteInputs.join(', ')}, which every runner config imports`]),
    ];
  };

  const suiteReadPartsIn = (workspace: IWorkspace): readonly string[] => {
    const readPaths = selection.changedPaths.filter(path =>
      suiteReadersOf([path]).includes(workspace.name),
    );
    return readPaths.length === 0
      ? []
      : [`the specs reading ${readPaths.join(', ')}, which related selection cannot follow`];
  };

  const rootCauseIn = (workspace: IWorkspace): null | string => {
    if (ownedChanges.has(workspace.name) || suiteReaders.has(workspace.name)) {
      return null;
    }
    if (selection.rootWidening?.onlyReached.has(workspace.name) === true) {
      return (
        `reached only by the change to ${selection.rootWidening.paths.join(', ')}, which moves ` +
        'what every workspace resolves'
      );
    }
    const reaching = reachingDependencyPathsIn(workspace);
    return reaching.length > 0 && dependencyChangesIn(workspace).length === 0
      ? `reached only by the change to ${reaching.join(', ')}, which every runner config imports`
      : null;
  };

  const relatedFallbackIn = (workspace: IWorkspace): null | string => {
    const paths = dependencyChangesIn(workspace);
    const deleted = paths.find(path => deletedPaths.has(path));
    if (deleted !== undefined) {
      return `${deleted}, which its specs reach, was deleted`;
    }
    const withoutEmit = paths.find(path => !isEmitted(path));
    return withoutEmit === undefined ? null : `${withoutEmit} has no emitted file to follow`;
  };

  const hasUnmappedDependency = (paths: readonly string[]): boolean =>
    paths.some(path => !deletedPaths.has(path) && hasNoEmitMapping(path));

  const unheldReachOf = (workspace: IWorkspace): UnheldReach => {
    const paths = dependencyChangesIn(workspace);
    if (
      suiteReaders.has(workspace.name) ||
      !workspace.hasVitest ||
      paths.length === 0 ||
      hasUnmappedDependency(paths)
    ) {
      return { reach: DependencyReach.None };
    }
    const reason = relatedFallbackIn(workspace);
    return reason === null
      ? { reach: DependencyReach.Follows }
      : { reach: DependencyReach.Unfollowable, reason };
  };

  const dependencyReachOf = (workspace: IWorkspace): DependencyReach => {
    if (!ownedChanges.has(workspace.name)) {
      return unheldReachOf(workspace).reach;
    }
    const paths = dependencyChangesIn(workspace);
    if (!workspace.hasVitest || paths.length === 0) {
      return DependencyReach.None;
    }
    if (hasUnmappedDependency(paths)) {
      return DependencyReach.Unfollowable;
    }
    return relatedFallbackIn(workspace) === null
      ? DependencyReach.Follows
      : DependencyReach.Unfollowable;
  };

  const holdingOf = (workspace: IWorkspace): WorkspaceHolding => {
    if (ownedChanges.has(workspace.name)) {
      return { hold: WorkspaceHold.OwnChange };
    }
    const reason = rootCauseIn(workspace);
    return reason === null
      ? { dependencyReach: unheldReachOf(workspace), hold: WorkspaceHold.Neither }
      : { hold: WorkspaceHold.RootCauseOnly, reason };
  };
  return {
    coverageModeIn: workspace =>
      coverageModeOf({
        ...holdingOf(workspace),
        hasCoverageScript: workspace.hasCoverageScript,
        measuredInFull: options.all === true || included.has(`test:${workspace.name}`),
      }),
    dependencyChangesIn,
    dependencyReachIn: dependencyReachOf,
    movedTestInputs,
    ownedChanges,
    relatedFallbackIn,
    rootCausePartsIn,
    suiteReadPartsIn,
  };
};

const testReporterSuffixOf = (kit: PlanKit, workspace: IWorkspace): string =>
  workspace.hasVitest
    ? ` ${testReporterOf({
        id: `${CheckFamily.Test}:${workspace.name}`,
        root: kit.facts.repository.root,
      })
        .args.map(shellQuote)
        .join(' ')}`
    : '';

interface CoverageDeltaRun {
  readonly files: readonly string[];
  readonly flags?: CommandSpec['flags'];
  readonly label: string;
  readonly workspaceCheckOf: WorkspaceCheckOf;
}

const coverageDeltaCheckOf = (
  kit: PlanKit,
  workspace: SuiteWorkspace<IWorkspace>,
  { files, flags, label, workspaceCheckOf }: CoverageDeltaRun,
): Check => {
  const command = shellCommand('node', {
    args: [Paths.workspaces[WorkspaceId.ToolingAgents].scripts['coverage-delta'].path],
    flags: { base: kit.facts.base, cwd: workspace.path, workspace: workspace.name, ...flags },
    rest: files,
  });
  return { ...workspaceCheckOf(CheckFamily.Test, workspace, { command }), label };
};

/**
 * Builds the coverage-delta command that runs the named spec files of one workspace.
 */
export const namedSpecCommandOf = (
  workspace: Pick<IWorkspace, 'name' | 'path'>,
  specs: readonly string[],
): string =>
  shellCommand('node', {
    args: [Paths.workspaces[WorkspaceId.ToolingAgents].scripts['coverage-delta'].path],
    flags: { cwd: workspace.path, spec: specs, workspace: workspace.name },
  });

interface DeltaDependencies {
  readonly flags: NonNullable<CommandSpec['flags']>;
  /**
   * The part of the delta run's scope left to CI, with the reason, where its dependency changes
   * cannot be followed.
   */
  readonly partLeftToCi: null | string;
}

const deltaDependenciesOf = (coverage: TestCoverage, workspace: IWorkspace): DeltaDependencies => {
  switch (coverage.dependencyReachIn(workspace)) {
    case DependencyReach.Follows:
      return {
        flags: { 'dependency-file': coverage.dependencyChangesIn(workspace) },
        partLeftToCi: null,
      };
    case DependencyReach.None:
      return { flags: {}, partLeftToCi: null };
    case DependencyReach.Unfollowable:
      return {
        flags: {},
        partLeftToCi:
          `the specs reaching only ${coverage.dependencyChangesIn(workspace).join(', ')}, which ` +
          'related selection cannot follow',
      };
  }
};

const testCheckAtMode = (
  kit: PlanKit,
  workspaceCheckOf: WorkspaceCheckOf,
  coverage: TestCoverage,
  workspace: SuiteWorkspace<IWorkspace>,
): Check => {
  const decision = coverage.coverageModeIn(workspace);
  switch (decision.mode) {
    case CoverageMode.Delta: {
      const files = (coverage.ownedChanges.get(workspace.name) ?? []).map(entry => entry.path);
      const { flags, partLeftToCi } = deltaDependenciesOf(coverage, workspace);
      const parts = [
        ...coverage.rootCausePartsIn(workspace),
        ...(partLeftToCi === null ? [] : [partLeftToCi]),
        ...coverage.suiteReadPartsIn(workspace),
      ];
      const labelSuffix = partLeftToCi === null ? '' : '; its dependency changes are left to CI';
      return {
        ...coverageDeltaCheckOf(kit, workspace, {
          files,
          flags,
          label: `coverage-delta (${files.length} files${labelSuffix})`,
          workspaceCheckOf,
        }),
        leftToCi:
          parts.length === 0
            ? undefined
            : { part: LeftToCiPart.Part, reason: parts.join(', and ') },
      };
    }
    case CoverageMode.Full:
      return workspaceCheckOf(CheckFamily.Test, workspace, {
        script: 'test:cov',
        suffix: testReporterSuffixOf(kit, workspace),
      });
    case CoverageMode.LeftToCi:
      return {
        ...workspaceCheckOf(CheckFamily.Test, workspace, {
          script: workspace.suiteScript,
          suffix: testReporterSuffixOf(kit, workspace),
        }),
        leftToCi: { part: LeftToCiPart.Whole, reason: decision.reason },
      };
    case CoverageMode.None:
      return workspaceCheckOf(CheckFamily.Test, workspace, {
        script: workspace.suiteScript,
        suffix: testReporterSuffixOf(kit, workspace),
      });
    case CoverageMode.Related: {
      const files = coverage.dependencyChangesIn(workspace);
      const parts = coverage.rootCausePartsIn(workspace);
      return {
        ...coverageDeltaCheckOf(kit, workspace, {
          files,
          flags: { dependency: true },
          label: `related (${files.length} dependency files)`,
          workspaceCheckOf,
        }),
        leftToCi:
          parts.length === 0
            ? undefined
            : { part: LeftToCiPart.Part, reason: parts.join(', and ') },
      };
    }
  }
};

/**
 * Plans the typecheck, suite, broad lint and application build of each affected workspace.
 */
export const workspaceFamilyChecksOf = (
  kit: PlanKit,
  workspaceCheckOf: WorkspaceCheckOf,
  coverage: TestCoverage,
): Check[] => [
  ...kit.selection.affectedList
    .filter(
      workspace =>
        WorkspaceFamilyReach[CheckFamily.Typecheck](workspace) &&
        (kit.selection.programAffected.has(workspace.name) ||
          kit.facts.included.has(`typecheck:${workspace.name}`)),
    )
    .map(workspace => workspaceCheckOf(CheckFamily.Typecheck, workspace, { script: 'typecheck' })),
  ...kit.selection.affectedList
    .filter(hasSuiteScript)
    .map(workspace => testCheckAtMode(kit, workspaceCheckOf, coverage, workspace)),
  ...kit.selection.affectedList
    .filter(
      workspace =>
        WorkspaceFamilyReach[CheckFamily.LintBroad](workspace) &&
        kit.facts.included.has(`lint-broad:${workspace.name}`),
    )
    .map(workspace =>
      workspaceCheckOf(CheckFamily.LintBroad, workspace, {
        script: 'eslint:cached',
        suffix: ' --quiet',
      }),
    ),
  ...kit.selection.bundleList
    .filter(
      workspace =>
        WorkspaceFamilyReach[CheckFamily.Bundle](workspace) &&
        ((kit.facts.options['build-apps'] === true &&
          kit.selection.bundleAffected.has(workspace.name)) ||
          kit.facts.included.has(`bundle:${workspace.name}`)),
    )
    .map(workspace => workspaceCheckOf(CheckFamily.Bundle, workspace, { script: 'build' })),
];

/**
 * Plans the library builds the other checks require and those of the affected and included
 * libraries, each with the builds of its compiled dependencies, in the order their dependencies
 * need.
 */
export const plannedBuildsOf = (
  { facts: { graph, included, repository }, fingerprints, selection }: PlanKit,
  workspaceCheckOf: WorkspaceCheckOf,
  mechanical: readonly Check[],
): PlannedBuilds => {
  const isCompiledName = (name: string): boolean =>
    repository.findWorkspace({ name })?.isCompiled === true;

  const buildOrder = topologicalOrder(
    new Set(
      [
        ...mechanical.flatMap(check => check.requires).map(id => id.slice('build:'.length)),
        ...[...selection.programAffected].filter(isCompiledName),
        ...[...included]
          .filter(id => id.startsWith('build:'))
          .map(id => id.slice('build:'.length))
          .filter(isCompiledName),
      ].flatMap(name => [name, ...fingerprints.compiledDependencies(name)]),
    ),
    graph.dependencies,
  );
  return {
    buildOrder,
    builds: buildOrder
      .flatMap(name => repository.findWorkspace({ name }) ?? [])
      .filter(WorkspaceFamilyReach[CheckFamily.Build])
      .map(workspace =>
        workspaceCheckOf(CheckFamily.Build, workspace, {
          command: repository.libraries.buildCommandOf(workspace),
        }),
      ),
  };
};
