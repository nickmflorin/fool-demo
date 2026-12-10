import { z } from 'zod';

import { AgentId } from '../../../../config/generated/agent-ids.mts';
import { ReviewCorpusKindSchema, ReviewCorpusReaderNameSchema } from '../../../rules/schemas.mts';

import {
  StoppedReviewCause,
  StoppedReviewOwedReason,
  StoppedReviewReaderLaunchKind,
  StoppedReviewReaderState,
} from './constants.mts';

/**
 * Defines how an owed reader of a stopped review was launched, as its record file stores it.
 */
export const StoppedReviewReaderLaunchSchema = z.discriminatedUnion('kind', [
  z.object({
    agentId: z.string().min(1).nullable(),
    file: z.string().min(1),
    kind: z.literal(StoppedReviewReaderLaunchKind.Prompted),
  }),
  z.object({
    agentId: z.string().min(1),
    kind: z.literal(StoppedReviewReaderLaunchKind.Unrecorded),
  }),
  z.object({ kind: z.literal(StoppedReviewReaderLaunchKind.Never) }),
]);

const owedReaderOf = (value: unknown): unknown => {
  if (typeof value !== 'object' || value === null) {
    return value;
  }
  if (!('state' in value) || value.state !== StoppedReviewReaderState.Owed || 'launch' in value) {
    return value;
  }
  if (!('agentId' in value) && !('file' in value)) {
    return value;
  }
  const agentId = 'agentId' in value ? value.agentId : null;
  const file = 'file' in value ? value.file : null;
  const rest = Object.fromEntries(
    Object.entries(value).filter(([key]) => key !== 'agentId' && key !== 'file'),
  );
  if (typeof file === 'string') {
    return { ...rest, launch: { agentId, file, kind: StoppedReviewReaderLaunchKind.Prompted } };
  }
  if (typeof agentId === 'string') {
    return { ...rest, launch: { agentId, kind: StoppedReviewReaderLaunchKind.Unrecorded } };
  }
  return { ...rest, launch: { kind: StoppedReviewReaderLaunchKind.Never } };
};

const CurrentStoppedReviewReaderSchema = z.discriminatedUnion('state', [
  z.object({
    agentId: z.string().min(1),
    file: z.string().min(1),
    name: ReviewCorpusReaderNameSchema,
    state: z.literal(StoppedReviewReaderState.Reported),
  }),
  z.object({
    agentType: z.nativeEnum(AgentId),
    launch: StoppedReviewReaderLaunchSchema,
    name: ReviewCorpusReaderNameSchema,
    reasons: z.array(z.nativeEnum(StoppedReviewOwedReason)).min(1).readonly(),
    state: z.literal(StoppedReviewReaderState.Owed),
  }),
]);

/**
 * Defines a reader of a stopped review, reported or still owed, as its record file stores it,
 * including an owed reader stored with its agent id and file in place of a launch.
 */
export const StoppedReviewReaderSchema = z.preprocess(
  owedReaderOf,
  CurrentStoppedReviewReaderSchema,
);

/**
 * Defines the record of a stopped review as its record file stores it.
 */
export const StoppedReviewRecordSchema = z.object({
  cause: z.nativeEnum(StoppedReviewCause),
  corpora: z.array(ReviewCorpusKindSchema).readonly(),
  correctnessFile: z.string().min(1).nullable(),
  directory: z.string().min(1),
  head: z.string().min(1),
  pullRequest: z.number().int().positive(),
  readers: z.array(StoppedReviewReaderSchema).readonly(),
  sessionIds: z.array(z.string().min(1)).min(1).readonly(),
  stoppedAt: z.string().datetime({ offset: true }),
});
