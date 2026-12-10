import type { FeatureImport } from './types.mts';

import { FeatureImportVerdict } from './types.mts';

/**
 * Owns an app's declared order of feature nodes, and judges each import between its nodes against
 * that order.
 */
export class FeatureOrder {
  /**
   * The feature nodes, first to last in the declared order.
   */
  public readonly nodes: readonly string[];
  readonly #positions: ReadonlyMap<string, number>;

  private constructor(nodes: readonly string[], positions: ReadonlyMap<string, number>) {
    this.nodes = nodes;
    this.#positions = positions;
  }

  public static of(nodes: readonly string[]): FeatureOrder {
    return new FeatureOrder(nodes, new Map(nodes.map((node, position) => [node, position])));
  }

  /**
   * Checks whether the order lists a feature node.
   */
  public lists(node: string): boolean {
    return this.#positions.has(node);
  }

  /**
   * Judges one import between feature nodes against the order.
   */
  public verdictOf({ importer, target }: FeatureImport): FeatureImportVerdict {
    if (importer === target) {
      return FeatureImportVerdict.Allowed;
    }
    const targetPosition = this.#positions.get(target);
    if (targetPosition === undefined) {
      return FeatureImportVerdict.UnlistedTarget;
    }
    const importerPosition = this.#positions.get(importer);
    if (importerPosition === undefined) {
      return FeatureImportVerdict.UnlistedImporter;
    }
    return targetPosition < importerPosition
      ? FeatureImportVerdict.Allowed
      : FeatureImportVerdict.OutOfOrder;
  }
}
