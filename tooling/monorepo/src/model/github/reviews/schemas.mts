import { z } from 'zod';

import { ReviewWriteTargetKind } from '../../../config/pull-requests/review-write-classes.mts';

const AbsentSchema = z.never().optional();

/**
 * Defines the target of one write on a pull request, as a stored record holds it.
 *
 * GitHub's GraphQL reply and thread mutations take the review the comment joins, and the thread
 * mutation also takes the start line, the start side and the subject type, each of which changes
 * what is posted.
 */
export const WriteTargetSchema = z.discriminatedUnion('kind', [
  z.object({
    id: AbsentSchema,
    kind: z.literal(ReviewWriteTargetKind.Anchor),
    line: z.number().int().nullable(),
    path: z.string(),
    reviewId: z.string().optional(),
    side: z.string(),
    startLine: z.number().int().optional(),
    startSide: z.string().optional(),
    subjectType: z.string().optional(),
  }),
  z.object({
    id: z.number().int(),
    kind: z.literal(ReviewWriteTargetKind.Comment),
    line: AbsentSchema,
    path: AbsentSchema,
    reviewId: AbsentSchema,
    side: AbsentSchema,
    startLine: AbsentSchema,
    startSide: AbsentSchema,
    subjectType: AbsentSchema,
  }),
  z.object({
    id: z.number().int(),
    kind: z.literal(ReviewWriteTargetKind.IssueComment),
    line: AbsentSchema,
    path: AbsentSchema,
    reviewId: AbsentSchema,
    side: AbsentSchema,
    startLine: AbsentSchema,
    startSide: AbsentSchema,
    subjectType: AbsentSchema,
  }),
  z.object({
    id: z.string(),
    kind: z.literal(ReviewWriteTargetKind.Node),
    line: AbsentSchema,
    path: AbsentSchema,
    reviewId: AbsentSchema,
    side: AbsentSchema,
    startLine: AbsentSchema,
    startSide: AbsentSchema,
    subjectType: AbsentSchema,
  }),
  z.object({
    id: AbsentSchema,
    kind: z.literal(ReviewWriteTargetKind.None),
    line: AbsentSchema,
    path: AbsentSchema,
    reviewId: AbsentSchema,
    side: AbsentSchema,
    startLine: AbsentSchema,
    startSide: AbsentSchema,
    subjectType: AbsentSchema,
  }),
  z.object({
    id: z.number().int().nullable(),
    kind: z.literal(ReviewWriteTargetKind.Review),
    line: AbsentSchema,
    path: AbsentSchema,
    reviewId: AbsentSchema,
    side: AbsentSchema,
    startLine: AbsentSchema,
    startSide: AbsentSchema,
    subjectType: AbsentSchema,
  }),
  z.object({
    id: z.string(),
    kind: z.literal(ReviewWriteTargetKind.Thread),
    line: AbsentSchema,
    path: AbsentSchema,
    reviewId: z.string().optional(),
    side: AbsentSchema,
    startLine: AbsentSchema,
    startSide: AbsentSchema,
    subjectType: AbsentSchema,
  }),
]);
