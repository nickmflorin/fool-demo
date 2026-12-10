import { z } from 'zod';

import { ReviewedFileContent } from '../classifications/constants.mts';
import { ResolvedReviewChecksSchema } from '../classifications/index.mts';

import { ChangedFileKind, UnreviewableReason } from './constants.mts';

const FileClassificationSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    content: z.nativeEnum(ReviewedFileContent),
    kind: z.literal(ChangedFileKind.Production),
    path: z.string(),
  }),
  z.strictObject({
    kind: z.literal(ChangedFileKind.Test),
    path: z.string(),
    triggered: z.boolean(),
    triggers: z.array(z.string()).readonly(),
  }),
  z.strictObject({
    kind: z.literal(ChangedFileKind.Unreviewable),
    path: z.string(),
    reason: z.nativeEnum(UnreviewableReason),
  }),
]);

/**
 * Defines one review pass as the review passes file stores it.
 */
export const ReviewPassSchema = z.strictObject({
  covered: z.array(z.string()).readonly(),
  cut: z.array(z.string()).readonly(),
  pass: z.number().int().positive(),
});

/**
 * Defines the review passes file as it is stored.
 */
export const ReviewPassesSchema = z.strictObject({
  head: z.string(),
  passes: z.array(ReviewPassSchema).readonly(),
});

/**
 * Defines a review's file classifications as the classification file stores them.
 */
export const ReviewFileClassificationsSchema = z.strictObject({
  checks: ResolvedReviewChecksSchema,
  files: z.array(FileClassificationSchema).readonly(),
});
