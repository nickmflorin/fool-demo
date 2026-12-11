import { z } from 'zod';

import {
  PullRequestOperation,
  PullRequestOperationSteps,
} from '../../../../config/pull-requests/orchestration.mts';

import { PullRequestStatusSessionIdPattern } from './constants.mts';

const stageSchemaOf = <Operation extends PullRequestOperation>(operation: Operation) =>
  z.object({
    operation: z.literal(operation),
    step: z.enum(PullRequestOperationSteps[operation]),
  });

/**
 * Defines an operation on a pull request and the step of it reached, a step the operation has.
 */
export const PullRequestOperationStageSchema = z.discriminatedUnion('operation', [
  stageSchemaOf(PullRequestOperation.Address),
  stageSchemaOf(PullRequestOperation.FixCi),
  // <--- DEMO ONLY ---> implement: an issue-implementing unit on the status board, for unattended runs
  stageSchemaOf(PullRequestOperation.Implement),
  stageSchemaOf(PullRequestOperation.Land),
  stageSchemaOf(PullRequestOperation.Rebase),
  stageSchemaOf(PullRequestOperation.ReReview),
  stageSchemaOf(PullRequestOperation.Review),
  stageSchemaOf(PullRequestOperation.Verify),
]);

const PullRequestNumberSchema = z.number().int().positive();

// <--- DEMO ONLY ---> implement: the issue an entry's work closes
const IssueNumberSchema = z.number().int().positive();

const QueuePositionSchema = z.number().int().positive().nullable();

const WriterSchema = z.string().min(1).nullable();

/**
 * Defines one pull request's entry as a status file stores it.
 */
export const StoredPullRequestStatusEntrySchema = PullRequestOperationStageSchema.and(
  z.object({
    // <--- DEMO ONLY ---> implement: the issue an entry's work closes
    issue: IssueNumberSchema.nullable().default(null),
    lastEvent: z.object({
      at: z.string().datetime({ precision: 3 }),
      text: z.string().min(1),
    }),
    number: PullRequestNumberSchema,
    queuePosition: QueuePositionSchema,
    title: z.string().min(1).nullable(),
    writer: WriterSchema,
  }),
);

/**
 * Defines a session's pull request status file as it is stored.
 */
export const StoredPullRequestStatusBoardSchema = z.object({
  entries: z.array(StoredPullRequestStatusEntrySchema).readonly(),
});

/**
 * Defines a pull request's status as a caller records it, the title and the issue left out where
 * unchanged.
 */
export const PullRequestStatusUpdateSchema = PullRequestOperationStageSchema.and(
  z.object({
    // <--- DEMO ONLY ---> implement: the issue an entry's work closes
    issue: IssueNumberSchema.optional(),
    number: PullRequestNumberSchema,
    queuePosition: QueuePositionSchema,
    title: z.string().min(1).optional(),
    writer: WriterSchema,
  }),
);

/**
 * Defines one record a caller makes on a status board: the pull request's status and the event.
 */
export const PullRequestStatusEntryInputSchema = z.object({
  event: z.string().min(1),
  status: PullRequestStatusUpdateSchema,
});

/**
 * Defines a session id as a status file's name accepts it.
 */
export const PullRequestStatusSessionIdSchema = z.string().regex(PullRequestStatusSessionIdPattern);
