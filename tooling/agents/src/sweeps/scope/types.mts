import type { SweepKind } from '@tooling/monorepo/config/sweeps';

/**
 * Defines one named group of files a sweep hands to a single agent.
 */
export interface ScopeArea {
  /**
   * The repository-relative paths the area holds.
   */
  readonly files: readonly string[];
  /**
   * The area's name, numbered in order.
   */
  readonly name: string;
}

/**
 * Defines the areas a sweep scope resolved to.
 */
export interface ResolvedScope {
  /**
   * The areas, in order, that together hold every file the sweep covers.
   */
  readonly areas: readonly ScopeArea[];
}

/**
 * Defines the repository facts a scope resolution reads.
 *
 * The seam lets a spec resolve a scope without git or the filesystem, and keeps the module free of
 * load-time resolution.
 */
export interface ScopeSource {
  /**
   * A callback that lists the files the current branch changed against the given base.
   */
  readonly changedFiles: (base: string) => readonly string[];
  /**
   * A callback that reads the start of the file at the given path, or null where the file cannot be
   * read, which drops the file from the scope.
   */
  readonly headOf: (path: string) => null | string;
  readonly trackedFiles: () => readonly string[];
  /**
   * A callback that resolves a workspace name to its path, or null where no workspace has that
   * name.
   */
  readonly workspacePath: (name: string) => null | string;
}

/**
 * Defines the options that select, filter and split the files of a sweep.
 */
export interface ScopeOptions {
  readonly all?: boolean;
  /**
   * A base ref whose branch-changed files to include.
   */
  readonly branch?: string;
  /**
   * Workspace names or path prefixes to leave out.
   */
  readonly exclude?: readonly string[];
  readonly kind: SweepKind;
  /**
   * Workspace names or path prefixes to include.
   */
  readonly scope?: readonly string[];
  readonly source: ScopeSource;
  /**
   * The number of areas to split the files into.
   */
  readonly split?: number;
  /**
   * A callback that names the unit a file belongs to, so the files of one unit land in one area.
   * Where it is unset, each file is a unit of its own.
   */
  readonly unitOf?: (path: string) => string;
}
