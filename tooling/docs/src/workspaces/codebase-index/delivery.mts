import type { DeliveryModel, EmitFormat, ExportsRoot } from '@tooling/monorepo/config/workspaces';
import type { IWorkspace } from '@tooling/monorepo/model';

/**
 * Defines how a package reaches its consumers, as its manifest declares it.
 */
export interface Delivery {
  /**
   * The roots the `exports` map points into, `./dist/` or `./src/`, in the order the taxonomy
   * declares them; empty where the manifest declares no `exports` map.
   */
  readonly exportsRoots: readonly ExportsRoot[];
  /**
   * The module formats the emit carries, or null where the package is just-in-time and emits
   * nothing.
   */
  readonly formats: EmitFormat | null;
  readonly model: DeliveryModel;
}

/**
 * Defines the members of a workspace a delivery is read from.
 */
export type DeliveryWorkspace = Pick<IWorkspace, 'delivery' | 'emitFormats' | 'exports'>;

/**
 * Reads how a package reaches its consumers from its workspace.
 *
 * @returns {Delivery | null}
 *   The package's delivery model, formats and exports roots, or null where its manifest declares no
 *   delivery model, as an app's does not.
 */
export const deliveryOf = (workspace: DeliveryWorkspace): Delivery | null =>
  workspace.delivery === null
    ? null
    : {
        exportsRoots: workspace.exports.roots,
        formats: workspace.emitFormats,
        model: workspace.delivery,
      };
