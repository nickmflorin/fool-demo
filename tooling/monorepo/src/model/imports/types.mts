import type ts from 'typescript';

/**
 * Defines the imports of one file, split into the checkout files they resolve to and the
 * specifiers that resolve to none.
 */
export interface FileImports {
  readonly resolved: readonly string[];
  readonly unresolved: readonly string[];
}

/**
 * Defines the files a walk over imports reaches, with the specifiers it could not resolve.
 */
export interface ImportClosure {
  readonly files: ReadonlySet<string>;
  readonly unresolved: readonly string[];
}

export type ImportsLookup = Readonly<Partial<Record<string, FileImports>>>;

/**
 * Defines the import graph as consumers take it.
 */
export interface IImportGraph {
  /**
   * Collects every file reachable from the start files, with the specifiers that resolved to none.
   */
  closureOf(starts: readonly string[]): ImportClosure;
}

/**
 * Defines the source reach as consumers take it.
 */
export interface ISourceReach {
  /**
   * Reports whether the source files under a directory reach a path through their imports.
   */
  reaches(directory: string, path: string): boolean;
}

/**
 * Defines what a {@link SourceReach} is built over.
 */
export interface SourceReachOptions {
  /**
   * The import graph whose closure is taken over a directory's files.
   */
  readonly imports: IImportGraph;
  /**
   * The lister of the file paths under a directory.
   */
  readonly listFiles: (directory: string) => readonly string[];
}

export interface ProjectSettings {
  readonly cache: ts.ModuleResolutionCache;
  readonly options: ts.CompilerOptions;
}
