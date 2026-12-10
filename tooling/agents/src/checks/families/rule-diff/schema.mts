import { z } from 'zod';
import { RuleDiffViolationSchema } from '@tooling/monorepo/model';

/**
 * Defines the reply the model returns for the prompt of one file, as the judge parses it.
 */
export const RuleDiffReplySchema = z.object({
  violations: z.array(RuleDiffViolationSchema),
});

export type { RuleDiffViolation } from '@tooling/monorepo/model';

export type RuleDiffReply = z.infer<typeof RuleDiffReplySchema>;
