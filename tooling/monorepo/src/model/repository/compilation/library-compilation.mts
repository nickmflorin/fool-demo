import type { Result } from '@tooling/lib/errors';

import type {
  LibraryCompileSelection,
  LibraryCompileSelectionOptions,
  LibraryCompileStep,
  LibraryCompileStepOptions,
  LibraryGraph,
  PlannedLibraryCompile,
} from './types.mts';
import type { IWorkspace, WorkspaceCompileRun } from '../../workspace/types.mts';

import { NoCompiledLibraryError, UnknownWorkspaceError } from '../../../errors/index.mts';
import { WorkspaceBuildState, WorkspaceCompileScript } from '../../workspace/index.mts';

import {
  FastLibraryCompileCommand,
  LibraryCompileCommand,
  LibraryCompileMode,
  LibraryCompileReason,
  OnlyLibraryCompileFlag,
} from './constants.mts';

type ScopeResult<T> = Result<T, UnknownWorkspaceError>;

const CompileReasonsOfBuildState = {
  [WorkspaceBuildState.Stale]: LibraryCompileReason.Stale,
  [WorkspaceBuildState.Unbuilt]: LibraryCompileReason.Unbuilt,
} as const satisfies Record<
  Exclude<WorkspaceBuildState, typeof WorkspaceBuildState.Built>,
  LibraryCompileReason
>;

/**
 * Plans and runs the compile of a repository's libraries.
 */
export class LibraryCompilation {
  private readonly graph: LibraryGraph;

  public constructor(graph: LibraryGraph) {
    this.graph = graph;
  }

  /**
   * The compiled workspaces at least one other workspace depends on.
   */
  public get consumed(): readonly IWorkspace[] {
    return this.graph.workspaces.filter(
      workspace => workspace.isCompiled && this.graph.consumersOf(workspace.name).length > 0,
    );
  }

  private fromScope<T>(
    scopes: readonly string[],
    read: (libraries: readonly IWorkspace[]) => T,
  ): ScopeResult<T> {
    const scoped = this.inScope(scopes);
    if (scoped.error !== undefined) {
      return { error: scoped.error };
    }
    return { data: read(scoped.data) };
  }

  private plannedAmong(ordered: readonly IWorkspace[]): PlannedLibraryCompile[] {
    const reasons = new Map<string, LibraryCompileReason>();
    for (const library of ordered) {
      const state = library.buildState;
      if (state !== WorkspaceBuildState.Built) {
        reasons.set(library.name, CompileReasonsOfBuildState[state]);
      } else if (
        this.graph
          .compiledDependenciesOf(library.name)
          .some(dependency => reasons.has(dependency.name) || dependency.isBuiltAfter(library))
      ) {
        reasons.set(library.name, LibraryCompileReason.Dependency);
      }
    }
    return ordered.flatMap(library => {
      const reason = reasons.get(library.name);
      return reason === undefined ? [] : [{ library, reason }];
    });
  }

  /**
   * Selects the compiles of the named libraries alone, or of every library in the closure where no
   * scope is named, each compiled whether or not it is built, with the libraries in the closure
   * left unnamed that are not built from current sources. Yields the
   * {@link NoCompiledLibraryError} for a scope naming no library in the closure, whatever else the
   * scopes name.
   */
  private selectionOfNamed(
    closure: readonly IWorkspace[],
    scopes: readonly string[],
  ): Result<LibraryCompileSelection, NoCompiledLibraryError> {
    const compiled = new Set(closure.map(library => library.name));
    const refused = scopes.find(scope => !compiled.has(scope));
    if (refused !== undefined) {
      return { error: new NoCompiledLibraryError({ reference: refused }) };
    }
    const names = scopes.length === 0 ? compiled : new Set(scopes);
    const byNaming = Map.groupBy(closure, library => names.has(library.name));
    const named = byNaming.get(true) ?? [];
    const planned = new Map(
      this.stepsOf(this.plannedAmong(closure)).map(step => [step.library.name, step]),
    );
    return {
      data: {
        inScope: named,
        outdatedDependencies: (byNaming.get(false) ?? []).filter(
          library => library.buildState !== WorkspaceBuildState.Built,
        ),
        steps: named.map(
          library => planned.get(library.name) ?? { library, reason: null, rebuildsInFull: false },
        ),
      },
    };
  }

  private stepOf({ earlier, library, reason }: LibraryCompileStepOptions): LibraryCompileStep {
    const followsRebuild = this.graph
      .compiledDependenciesOf(library.name)
      .some(dependency => earlier.has(dependency.name));
    switch (library.buildState) {
      case WorkspaceBuildState.Built:
        return { library, reason, rebuildsInFull: reason !== null || followsRebuild };
      case WorkspaceBuildState.Stale:
        return { library, reason, rebuildsInFull: true };
      case WorkspaceBuildState.Unbuilt:
        return { library, reason, rebuildsInFull: followsRebuild };
    }
  }

  /**
   * Turns libraries selected in compile order into a run's compile steps, marking each step that
   * rebuilds its library in full.
   */
  private stepsOf(
    selected: readonly Pick<LibraryCompileStep, 'library' | 'reason'>[],
  ): LibraryCompileStep[] {
    const earlier = new Set<string>();
    return selected.map(selection => {
      const step = this.stepOf({ ...selection, earlier });
      earlier.add(selection.library.name);
      return step;
    });
  }

  /**
   * Builds the command that compiles one library alone, whether or not it is built, and none of its
   * dependencies.
   */
  public buildCommandOf(library: IWorkspace): string {
    switch (library.scripts.buildScript) {
      case 'build':
      case WorkspaceCompileScript.Compile: {
        return `${LibraryCompileCommand} ${OnlyLibraryCompileFlag} ${library.name}`;
      }
      case WorkspaceCompileScript.CompileFast: {
        return `${FastLibraryCompileCommand} ${OnlyLibraryCompileFlag} ${library.name}`;
      }
    }
  }

  /**
   * Runs one compile of a run and returns its exit status, after deleting the library's orphaned
   * outputs and, where the step rebuilds in full, its build-info.
   *
   * The orphaned outputs are deleted before every compile because `tsc -b` skips a project whose
   * build-info matches without checking its outputs, so leftovers in an existing checkout would
   * otherwise stay.
   */
  public compile(
    { library, rebuildsInFull }: LibraryCompileStep,
    compileRun: WorkspaceCompileRun,
  ): number {
    library.removeOrphanedEmits();
    if (rebuildsInFull) {
      library.invalidateBuild();
    }
    return library.compileAndStamp(compileRun);
  }

  /**
   * Builds the command that compiles the libraries the scopes reach, for a person to run.
   */
  public fastCompileCommand(scopes: readonly string[]): string {
    return [FastLibraryCompileCommand, ...scopes].join(' ');
  }

  /**
   * Orders libraries so that each follows the compiled dependencies it has among them.
   */
  public inCompileOrder(libraries: readonly IWorkspace[]): readonly IWorkspace[] {
    const members = new Map(libraries.map(library => [library.name, library]));
    const visited = new Set<string>();
    const ordered: IWorkspace[] = [];

    const visit = (library: IWorkspace): void => {
      if (visited.has(library.name)) {
        return;
      }
      visited.add(library.name);
      for (const dependency of this.graph.compiledDependenciesOf(library.name)) {
        const member = members.get(dependency.name);
        if (member !== undefined) {
          visit(member);
        }
      }
      ordered.push(library);
    };

    for (const library of libraries) {
      visit(library);
    }
    return ordered;
  }

  /**
   * Resolves the compiled libraries a scope reaches: each named workspace that compiles and its
   * compiled dependencies, or every consumed library where no scope is named. Yields the
   * {@link UnknownWorkspaceError} for a scope naming no workspace.
   */
  public inScope(scopes: readonly string[]): ScopeResult<readonly IWorkspace[]> {
    if (scopes.length === 0) {
      return { data: this.consumed };
    }
    const byName = new Map(this.graph.workspaces.map(workspace => [workspace.name, workspace]));
    const reached = new Map<string, IWorkspace>();
    for (const scope of scopes) {
      const named = byName.get(scope);
      if (named === undefined) {
        return { error: new UnknownWorkspaceError({ reference: scope }) };
      }
      if (named.isCompiled) {
        reached.set(named.name, named);
      }
      for (const dependency of this.graph.compiledDependenciesOf(scope)) {
        reached.set(dependency.name, dependency);
      }
    }
    return { data: [...reached.values()] };
  }

  /**
   * Selects the libraries a scope reaches and the compiles a run makes among them, as the
   * {@link LibraryCompileMode} sets. Yields the {@link UnknownWorkspaceError} for a scope naming no
   * workspace and, under {@link LibraryCompileMode.Only}, the {@link NoCompiledLibraryError} for a
   * scope naming a workspace that compiles nothing, even beside scopes that name compiled ones.
   */
  public selection({
    mode,
    scopes,
  }: LibraryCompileSelectionOptions): Result<
    LibraryCompileSelection,
    NoCompiledLibraryError | UnknownWorkspaceError
  > {
    const scoped = this.inScope(scopes);
    if (scoped.error !== undefined) {
      return { error: scoped.error };
    }
    const inScope = this.inCompileOrder(scoped.data);
    switch (mode) {
      case LibraryCompileMode.All: {
        return {
          data: {
            inScope,
            outdatedDependencies: [],
            steps: this.stepsOf(inScope.map(library => ({ library, reason: null }))),
          },
        };
      }
      case LibraryCompileMode.Only: {
        return this.selectionOfNamed(inScope, scopes);
      }
      case LibraryCompileMode.Planned: {
        return {
          data: {
            inScope,
            outdatedDependencies: [],
            steps: this.stepsOf(this.plannedAmong(inScope)),
          },
        };
      }
    }
  }

  /**
   * Lists the libraries in scope whose emit is out of step with their sources, or yields the
   * {@link UnknownWorkspaceError} for a scope naming no workspace.
   */
  public stale(scopes: readonly string[]): ScopeResult<readonly IWorkspace[]> {
    return this.fromScope(scopes, libraries =>
      libraries.filter(library => library.buildState === WorkspaceBuildState.Stale),
    );
  }

  /**
   * Plans the libraries in scope that a run compiles, in compile order and each with its reason, or
   * yields the {@link UnknownWorkspaceError} for a scope naming no workspace.
   */
  public toCompile(scopes: readonly string[]): ScopeResult<readonly PlannedLibraryCompile[]> {
    return this.fromScope(scopes, libraries => this.plannedAmong(this.inCompileOrder(libraries)));
  }

  /**
   * Lists the libraries in scope whose emit directory holds no file, or yields the
   * {@link UnknownWorkspaceError} for a scope naming no workspace.
   */
  public uncompiled(scopes: readonly string[]): ScopeResult<readonly IWorkspace[]> {
    return this.fromScope(scopes, libraries => libraries.filter(library => library.isUnbuilt));
  }
}
