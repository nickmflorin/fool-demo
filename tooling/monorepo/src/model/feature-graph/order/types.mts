/**
 * Defines the verdicts an app's feature order gives one import between its feature nodes.
 */
export const FeatureImportVerdict = Object.freeze({
  /**
   * An import of the importer itself, or of a node the order lists before the importer.
   */
  Allowed: 'allowed',
  /**
   * An import between two listed nodes, of a node the order does not list before the importer.
   */
  OutOfOrder: 'out-of-order',
  /**
   * An import of a listed node, made by a node the order does not list.
   */
  UnlistedImporter: 'unlisted-importer',
  /**
   * An import of a node the order does not list, whatever node makes it.
   */
  UnlistedTarget: 'unlisted-target',
} as const);

export type FeatureImportVerdict = (typeof FeatureImportVerdict)[keyof typeof FeatureImportVerdict];

/**
 * Defines one import between two feature nodes of an app.
 */
export interface FeatureImport {
  /**
   * The node whose file makes the import.
   */
  readonly importer: string;
  /**
   * The node that holds the imported file.
   */
  readonly target: string;
}
