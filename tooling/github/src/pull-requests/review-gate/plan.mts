import { z } from 'zod';
import { FeedbackItemSchema, Outcome } from '@tooling/monorepo/model';

/**
 * Defines what a review of a pull request head is to do: skip it, review it or record its final
 * outcome with the feedback items it rests on.
 */
export const PlanSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('skip'), reason: z.string() }),
  z.object({ head: z.string(), kind: z.literal('review'), rulePaths: z.array(z.string()) }),
  z.object({
    findings: z.array(FeedbackItemSchema),
    head: z.string(),
    kind: z.literal('final'),
    outcome: z.nativeEnum(Outcome),
    summary: z.string(),
  }),
]);

export type Plan = z.infer<typeof PlanSchema>;
