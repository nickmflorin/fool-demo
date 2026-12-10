import type { FileImports, IImportGraph, ImportClosure, ImportsLookup } from './types.mts';

import { Lazy } from '../base/index.mts';

import { CompilerImports } from './compiler-imports.mts';
import { NoImports } from './constants.mts';

/**
 * Answers which files of a checkout a set of files reaches through its imports, reading each
 * file's imports once.
 */
export class ImportGraph implements IImportGraph {
  readonly #memo = new Map<string, FileImports>();
  readonly #read: (path: string) => FileImports;

  private constructor(read: (path: string) => FileImports) {
    this.#read = read;
  }

  /**
   * Collects every file reachable from a frontier of files.
   *
   * The recursion runs once per breadth-first level rather than once per file, so the stack depth
   * stays bounded on a graph spanning a whole repository.
   */
  private reachedFrom(
    reached: ReadonlySet<string>,
    frontier: readonly string[],
  ): ReadonlySet<string> {
    if (frontier.length === 0) {
      return reached;
    }
    const grown = new Set([...reached, ...frontier]);
    return this.reachedFrom(grown, [
      ...new Set(
        frontier.flatMap(path => this.importsOf(path).resolved.filter(next => !grown.has(next))),
      ),
    ]);
  }

  /**
   * Builds a graph over the checkout at a root, reading each file's imports from disk the first
   * time the graph asks for them.
   *
   * @param {string} root The checkout root that every path the graph answers for is relative to.
   *
   * @returns {ImportGraph} The graph over that checkout.
   */
  public static at(root: string): ImportGraph {
    const compiler = new Lazy(() => CompilerImports.at(root));
    return new ImportGraph(path => compiler.value.read(path));
  }

  /**
   * Builds a graph over fixed import data, where a path the data lacks has no imports.
   *
   * @param {ImportsLookup} lookup The imports of each file, keyed by path.
   *
   * @returns {ImportGraph} The graph over that data.
   */
  public static of(lookup: ImportsLookup): ImportGraph {
    return new ImportGraph(path => lookup[path] ?? NoImports);
  }

  /**
   * Collects every file reachable from a set of start files, the start files included, and the
   * imports along the way that resolved to no file.
   *
   * @param {readonly string[]} starts The paths the walk begins from.
   *
   * @returns {ImportClosure}
   *   The reachable files, and each unresolved specifier as `path:specifier`.
   */
  public closureOf(starts: readonly string[]): ImportClosure {
    const files = this.reachedFrom(new Set(), [...new Set(starts)]);
    return {
      files,
      unresolved: [...files]
        .flatMap(path => this.importsOf(path).unresolved.map(specifier => `${path}:${specifier}`))
        .toSorted(),
    };
  }

  public importsOf(path: string): FileImports {
    const known = this.#memo.get(path);
    if (known !== undefined) {
      return known;
    }
    const imports = this.#read(path);
    this.#memo.set(path, imports);
    return imports;
  }
}
