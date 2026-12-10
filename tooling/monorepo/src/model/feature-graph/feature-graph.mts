import type { FeatureImport, FeatureOrder } from './order/index.mts';
import type { FeatureDependencies, FeatureGraphOptions, FileImportsReader } from './types.mts';
import type { IWorkspace } from '../workspace/types.mts';

import { Lazy } from '../base/index.mts';

import {
  AppFolder,
  MapColumnGap,
  MapPageName,
  SpecFilePattern,
  TestsFolder,
} from './constants.mts';
import { featureNodeOf } from './order/index.mts';

/**
 * Resolves which feature nodes each node of one frontend app imports, and renders the result as the
 * app's feature dependency map.
 *
 * It also names the listed nodes that hold no file, which the map would show as importing nothing.
 */
export class FeatureGraph {
  /**
   * The app's declared order of feature nodes.
   */
  public readonly order: FeatureOrder;
  /**
   * The frontend workspace whose app the graph covers.
   */
  public readonly workspace: IWorkspace;
  readonly #dependencies = new Lazy((): readonly FeatureDependencies[] => {
    const importsByImporter = Map.groupBy(this.edges(), ({ importer }) => importer);
    return this.order.nodes.map(node => {
      const targets = new Set((importsByImporter.get(node) ?? []).map(({ target }) => target));
      return {
        imports: [
          ...this.order.nodes.filter(listed => targets.has(listed)),
          ...[...targets].filter(target => !this.order.lists(target)).toSorted(),
        ],
        node,
      };
    });
  });
  readonly #listFiles: (directory: string) => readonly string[];
  readonly #emptyNodes = new Lazy((): readonly string[] => {
    const held = new Set(
      this.#listFiles(this.workspace.pathOf(AppFolder)).map(file => featureNodeOf(file.split('/'))),
    );
    return this.order.nodes.filter(node => !held.has(node));
  });
  readonly #imports: FileImportsReader;

  private constructor({ imports, listFiles, order, workspace }: FeatureGraphOptions) {
    this.#imports = imports;
    this.#listFiles = listFiles;
    this.order = order;
    this.workspace = workspace;
  }

  /**
   * The feature nodes each node imports, one entry per node in the declared order.
   */
  public get dependencies(): readonly FeatureDependencies[] {
    return this.#dependencies.value;
  }

  /**
   * The nodes the declared order lists that hold no file under the app folder, in that order.
   */
  public get emptyNodes(): readonly string[] {
    return this.#emptyNodes.value;
  }

  /**
   * The feature dependency map as text, one line per node naming the nodes it imports.
   */
  public get map(): string {
    const width = Math.max(...this.order.nodes.map(node => node.length)) + MapColumnGap;
    return this.dependencies
      .map(
        ({ imports, node }) =>
          `${node.padEnd(width)}imports ${imports.length === 0 ? 'nothing' : imports.join(', ')}`,
      )
      .join('\n');
  }

  /**
   * The path of the page that holds the map, or `null` for a workspace with no documentation
   * directory.
   */
  public get mapPage(): null | string {
    return this.workspace.docs === null ? null : `${this.workspace.docs}/${MapPageName}`;
  }

  private static isSpecFile(file: string, segments: readonly string[]): boolean {
    return (
      segments.includes(TestsFolder) || SpecFilePattern.test(file.slice(file.lastIndexOf('/') + 1))
    );
  }

  /**
   * Lists each import one feature node makes of another, one entry per imported file, across the
   * app's files that are not specs.
   */
  private edges(): readonly FeatureImport[] {
    const appPath = this.workspace.pathOf(AppFolder);
    return this.#listFiles(appPath).flatMap(file => {
      const segments = file.split('/');
      if (FeatureGraph.isSpecFile(file, segments)) {
        return [];
      }
      const importer = featureNodeOf(segments);
      if (importer === null) {
        return [];
      }
      return this.#imports.importsOf(`${appPath}/${file}`).resolved.flatMap(path => {
        const target = path.startsWith(`${appPath}/`)
          ? featureNodeOf(path.slice(appPath.length + 1).split('/'))
          : null;
        return target === null || target === importer ? [] : [{ importer, target }];
      });
    });
  }

  public static of(options: FeatureGraphOptions): FeatureGraph {
    return new FeatureGraph(options);
  }
}
