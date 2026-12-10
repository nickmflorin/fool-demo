import { z } from 'zod';

import { ReviewCorpusPlanRecordSchema } from '../../../rules/schemas.mts';

/**
 * Defines a run plan, the one corpus plan that serves every pull request of a review run, as its
 * file stores it.
 */
export const ParallelReviewRunPlanSchema = ReviewCorpusPlanRecordSchema.extend({
  readers: z
    .array(
      ReviewCorpusPlanRecordSchema.shape.readers.unwrap().element.required({ pullRequests: true }),
    )
    .readonly(),
});
