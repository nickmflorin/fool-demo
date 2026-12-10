import { z } from 'zod';

/**
 * Defines an app's order of feature nodes as `feature-order.json` stores it.
 */
export const FeatureOrderSchema = z
  .array(z.string().min(1))
  .readonly()
  .refine(nodes => new Set(nodes).size === nodes.length, 'a feature is listed once');

export type FeatureOrderData = z.infer<typeof FeatureOrderSchema>;
