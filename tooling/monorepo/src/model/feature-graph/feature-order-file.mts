import type { FeatureOrderData } from './schemas.mts';
import type { Lazy } from '../base/index.mts';

import { JsonFileModel } from '../base/index.mts';

import { FeatureOrder } from './order/index.mts';
import { FeatureOrderSchema } from './schemas.mts';

/**
 * An extension of {@link JsonFileModel} that reads the feature order a frontend workspace's
 * `feature-order.json` declares.
 */
export class FeatureOrderFile extends JsonFileModel<FeatureOrderData> {
  public static readonly absent = null;
  public static readonly schema = FeatureOrderSchema;

  public constructor(path: string, raw: FeatureOrderData | Lazy<FeatureOrderData>) {
    super(path, raw);
  }

  public get order(): FeatureOrder {
    return FeatureOrder.of(this.raw);
  }
}
