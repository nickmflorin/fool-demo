import type { Result } from '@tooling/lib/errors';

import type { LibraryCompileMode, LibraryCompileReason } from './constants.mts';
import type { NoCompiledLibraryError, UnknownWorkspaceError } from '../../../errors/index.mts';
import type { IWorkspace, WorkspaceCompileRun } from '../../workspace/types.mts';
import type { IRepository } from '../types.mts';

/**
 * Defines a library a run plans to compile, with the reason it does.
 */
export interface PlannedLibraryCompile {
  readonly library: IWorkspace;
  readonly reason: LibraryCompileReason;
}

/**
 * Defines one compile of a run.
 */
export interface LibraryCompileStep {
  readonly library: IWorkspace;
  /**
   * The reason the run compiles the library, or null under `--all`, where none was computed, and
   * under `--only` for a named library that the plan over its dependency closure would not compile.
   */
  readonly reason: LibraryCompileReason | null;
  /**
   * Whether the library's build-info is deleted before its compile, so that the compile rebuilds it
   * in full.
   *
   * `tsc -b` on a project with no `references` judges freshness from the project's own sources
   * alone, so a dependent must lose its build-info to be rebuilt against a dependency the run
   * recompiles.
   *
   * `tsc -b` also reads a source again only where it is newer than the build-info, as it is not
   * after a source edited during a compile or a `dist` seeded from another checkout. A stale
   * library compiled over its build-info can then emit nothing and exit 0, and its old output would
   * be stamped as current.
   */
  readonly rebuildsInFull: boolean;
}

/**
 * Defines what one compile step of a run is built from.
 */
export interface LibraryCompileStepOptions extends Pick<LibraryCompileStep, 'library' | 'reason'> {
  /**
   * The names of the libraries the run selected ahead of this one.
   */
  readonly earlier: ReadonlySet<string>;
}

/**
 * Defines the libraries a scope reaches, the compiles a run makes among them and the dependencies
 * that keep the run from compiling, each in compile order.
 */
export interface LibraryCompileSelection {
  /**
   * The compiled libraries the scope reaches, or the named ones alone under
   * {@link LibraryCompileMode.Only}.
   */
  readonly inScope: readonly IWorkspace[];
  /**
   * The compiled dependencies of the named libraries that are not named and not built from current
   * sources, which the run refuses to compile against, and none outside
   * {@link LibraryCompileMode.Only}.
   */
  readonly outdatedDependencies: readonly IWorkspace[];
  readonly steps: readonly LibraryCompileStep[];
}

/**
 * Defines the scope a selection reads and which libraries in it a run compiles.
 */
export interface LibraryCompileSelectionOptions {
  /**
   * The way the run selects its compiles among the libraries in scope.
   *
   * Under {@link LibraryCompileMode.Only}, each step's reason and full rebuild still come from the
   * plan over the whole dependency closure, and a scope naming a workspace that compiles nothing is
   * refused even beside scopes naming compiled libraries.
   */
  readonly mode: LibraryCompileMode;
  readonly scopes: readonly string[];
}

/**
 * Defines how a repository selects, orders and compiles its libraries.
 */
export interface ILibraryCompilation {
  buildCommandOf(library: IWorkspace): string;
  compile(step: LibraryCompileStep, compileRun: WorkspaceCompileRun): number;
  fastCompileCommand(scopes: readonly string[]): string;
  selection(
    options: LibraryCompileSelectionOptions,
  ): Result<LibraryCompileSelection, NoCompiledLibraryError | UnknownWorkspaceError>;
  toCompile(
    scopes: readonly string[],
  ): Result<readonly PlannedLibraryCompile[], UnknownWorkspaceError>;
}

/**
 * Defines the part of an {@link IRepository} that the library compilation reads.
 */
export type LibraryGraph = Pick<
  IRepository,
  'compiledDependenciesOf' | 'consumersOf' | 'workspaces'
>;
