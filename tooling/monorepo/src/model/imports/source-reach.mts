import type { IImportGraph, ISourceReach, SourceReachOptions } from './types.mts';

import { ResolvableExtensions } from './constants.mts';

/**
 * Answers whether the source files under a directory reach a given file through their imports,
 * computing each directory's reach once.
 */
export class SourceReach implements ISourceReach {
  readonly #closures = new Map<string, ReadonlySet<string>>();
  readonly #imports: IImportGraph;
  readonly #listFiles: (directory: string) => readonly string[];

  private constructor({ imports, listFiles }: SourceReachOptions) {
    this.#imports = imports;
    this.#listFiles = listFiles;
  }

  /**
   * Builds a reach over an import graph and a lister of the files under a directory.
   *
   * @param {SourceReachOptions} options The graph to walk and the directory lister.
   *
   * @returns {SourceReach} The reach over those two.
   */
  public static of(options: SourceReachOptions): SourceReach {
    return new SourceReach(options);
  }

  /**
   * Reports whether any resolvable source file listed under a directory imports a path, directly
   * or through other files.
   *
   * @param {string} directory The directory whose files the walk begins from.
   * @param {string} path The file being looked for.
   *
   * @returns {boolean} Whether the walk reaches that file.
   */
  public reaches(directory: string, path: string): boolean {
    const reached =
      this.#closures.get(directory) ??
      this.#imports.closureOf(
        this.#listFiles(directory).filter(file =>
          ResolvableExtensions.some(extension => file.endsWith(extension)),
        ),
      ).files;
    this.#closures.set(directory, reached);
    return reached.has(path);
  }
}
