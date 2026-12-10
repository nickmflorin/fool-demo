import { z } from 'zod';

import { ClaimReleaseSessionIdSchema } from '../schemas.mts';

import { BranchCoordinationEventKind } from './constants.mts';

const CheckpointRequestedFieldsSchema = z.object({
  kind: z.literal(BranchCoordinationEventKind.CheckpointRequested),
  sessionId: ClaimReleaseSessionIdSchema,
  targetBranch: z.string().min(1),
});

const PushedFieldsSchema = z.object({
  forced: z.boolean(),
  kind: z.literal(BranchCoordinationEventKind.Pushed),
  newHead: z.string().min(1),
  oldHead: z.string().min(1),
  sessionId: ClaimReleaseSessionIdSchema,
});

const RescuedFieldsSchema = z.object({
  kind: z.literal(BranchCoordinationEventKind.Rescued),
  ref: z.string().min(1),
  sessionId: ClaimReleaseSessionIdSchema,
});

const OwnedFieldsSchema = z.object({
  kind: z.literal(BranchCoordinationEventKind.Owned),
  operations: z.array(z.string().min(1)).readonly(),
  pullRequest: z.number().int().positive(),
  sessionId: ClaimReleaseSessionIdSchema,
});

const ReleasedFieldsSchema = z.object({
  kind: z.literal(BranchCoordinationEventKind.Released),
  operations: z.array(z.string().min(1)).readonly(),
  pullRequest: z.number().int().positive(),
  sessionId: ClaimReleaseSessionIdSchema,
});

const EventTimeSchema = z.string().datetime({ precision: 3 });

/**
 * Defines the fields of a branch coordination event as a session supplies them, before the time is
 * stamped.
 */
export const BranchCoordinationEventFieldsSchema = z.discriminatedUnion('kind', [
  CheckpointRequestedFieldsSchema,
  OwnedFieldsSchema,
  PushedFieldsSchema,
  ReleasedFieldsSchema,
  RescuedFieldsSchema,
]);

/**
 * Defines one branch coordination event as the events file stores it, with the time it was
 * recorded.
 */
export const BranchCoordinationEventSchema = z.discriminatedUnion('kind', [
  CheckpointRequestedFieldsSchema.extend({ at: EventTimeSchema }),
  OwnedFieldsSchema.extend({ at: EventTimeSchema }),
  PushedFieldsSchema.extend({ at: EventTimeSchema }),
  ReleasedFieldsSchema.extend({ at: EventTimeSchema }),
  RescuedFieldsSchema.extend({ at: EventTimeSchema }),
]);

/**
 * Defines a session's read position in a branch's events as its file stores it.
 */
export const BranchCoordinationReadPositionSchema = z.object({
  position: z.number().int().nonnegative(),
});
