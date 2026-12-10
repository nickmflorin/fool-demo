import { z } from 'zod';

import { FeedbackSeveritySchema } from '../../feedback/model.mts';
import { ReviewEvent } from '../enums.mts';
import { ShaSchema, TimestampSchema } from '../schemas.mts';

import { ManifestCommentSource, ManifestCommentStatus, ManifestStatus } from './enums.mts';

const ManifestCommentSchema = z.object({
  databaseId: z.number().int(),
  id: z.string().min(1),
  key: z.string().regex(/^c\d+$/),
  line: z.number().int().positive(),
  origin: z.nativeEnum(ManifestCommentSource),
  path: z.string().min(1),
  severity: FeedbackSeveritySchema,
  status: z.nativeEnum(ManifestCommentStatus),
});

export const ManifestV1Schema = z.object({
  baseRef: z.string(),
  bodyFile: z.string(),
  comments: z.array(ManifestCommentSchema),
  createdAt: TimestampSchema,
  headRef: z.string(),
  mode: z.string(),
  pendingReview: z.object({ databaseId: z.number().int(), id: z.string().min(1) }).nullable(),
  pr: z.number().int().positive(),
  questionsFile: z.string(),
  recommendedEvent: z.enum([ReviewEvent.Approve, ReviewEvent.RequestChanges]),
  refreshedAt: TimestampSchema,
  repo: z.string().regex(/^[^/]+\/[^/]+$/),
  reviewedHeadSha: ShaSchema,
  schemaVersion: z.literal(1),
  status: z.nativeEnum(ManifestStatus),
  submitted: z.object({ at: TimestampSchema, event: z.nativeEnum(ReviewEvent) }).nullable(),
  title: z.string(),
  updatedAt: TimestampSchema,
});
