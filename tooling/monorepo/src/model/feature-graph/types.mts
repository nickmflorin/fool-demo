import type { FileImports } from '../imports/index.mts';
import type { IWorkspace } from '../workspace/types.mts';
import type { FeatureOrder } from './order/index.mts';

/**
 * Defines the reader a feature graph asks for the imports of each file it covers.
 */
export interface FileImportsReader {
  /**
   * Reads the imports of the file at a path.
   */
  importsOf(path: string): FileImports;
}

/**
 * Defines what a feature graph is built from.
 */
export interface FeatureGraphOptions {
  readonly imports: FileImportsReader;
  /**
   * The lister of the files under a directory, each path relative to that directory.
   */
  readonly listFiles: (directory: string) => readonly string[];
  /**
   * The app's declared order of feature nodes.
   */
  readonly order: FeatureOrder;
  /**
   * The frontend workspace whose app the graph covers.
   */
  readonly workspace: IWorkspace;
}

/**
 * Defines the feature nodes one node of an app imports.
 */
export interface FeatureDependencies {
  /**
   * The nodes imported, the listed ones in their declared order followed by the unlisted ones by
   * name.
   */
  readonly imports: readonly string[];
  /**
   * The importing node.
   */
  readonly node: string;
}
