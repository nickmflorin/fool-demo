// <--- DEMO ONLY ---> autopilot: answers AskUserQuestion during an unattended run
import { z } from 'zod';

const TimeSchema = z.string().datetime({ precision: 3 });
const PullRequestsSchema = z.array(z.number().int().positive()).readonly();

/**
 * Describes one question of an `AskUserQuestion` call, as the harness passes it to a hook.
 */
export const AskedQuestionSchema = z.object({
  multiSelect: z.boolean().optional(),
  options: z.array(z.object({ description: z.string().optional(), label: z.string() })).readonly(),
  question: z.string().min(1),
});

/**
 * Describes the input of an `AskUserQuestion` call.
 */
export const AskedQuestionsInputSchema = z
  .object({ questions: z.array(AskedQuestionSchema).min(1).readonly() })
  .passthrough();

/**
 * Describes a session's autopilot state file.
 */
export const AutopilotStateSchema = z.object({
  decisions: z
    .array(z.object({ at: TimeSchema, chosen: z.string(), question: z.string() }))
    .readonly(),
  parked: z
    .array(
      z.object({
        at: TimeSchema,
        pullRequests: PullRequestsSchema,
        question: z.string(),
        reason: z.string(),
        recommended: z.string().nullable(),
      }),
    )
    .readonly(),
  startedAt: TimeSchema,
  takeovers: PullRequestsSchema,
});
