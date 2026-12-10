import type { ReviewPassesSchema, ReviewPassSchema } from '../schemas.mts';
import type { z } from 'zod';

/**
 * Describes one review pass as the review passes file stores it.
 */
export type ReviewPass = z.infer<typeof ReviewPassSchema>;

/**
 * Defines the reviewable paths of a change and the paths a pass cuts from them.
 */
export interface WithNextPassOptions {
  readonly cut: readonly string[];
  readonly reviewable: readonly string[];
}

/**
 * Describes the review passes file as it is stored.
 */
export type ReviewPassesData = z.infer<typeof ReviewPassesSchema>;
