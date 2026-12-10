import { z } from 'zod';

import type { ReviewLead } from './model.mts';
import type { FeedbackItemRecord } from './types.mts';

import {
  FeedbackAffectSchema,
  FeedbackAuthority,
  FeedbackAuthoritySchema,
  FeedbackFloorSchema,
  FeedbackKind,
  FeedbackRatingSchema,
  FeedbackRelationSchema,
  FeedbackRelationToLeadSchema,
  FeedbackSeveritySchema,
  FeedbackSourceSchema,
  FeedbackVerdictSchema,
  ReviewLeadSchema,
} from './model.mts';

const AnchorShape = {
  line: z.number().int().positive().optional(),
  path: z.string().min(1),
};

const SingleLine = /^[^\r\n]+$/;

const StatedShape = {
  ...AnchorShape,
  body: z.string().min(1),
  id: z.string().min(1).optional(),
  questionable: z.string().min(1).regex(SingleLine).optional(),
  relationToLead: FeedbackRelationToLeadSchema.optional(),
  sources: z.array(FeedbackSourceSchema).min(1),
  suggestion: z.string().min(1).optional(),
  summary: z.string().min(1).regex(SingleLine),
};

const AssessedShape = {
  ...StatedShape,
  affects: z
    .array(FeedbackAffectSchema)
    .min(1)
    .refine(affects => new Set(affects).size === affects.length),
  authority: FeedbackAuthoritySchema,
  classification: z.string().optional(),
  failingInput: z.boolean(),
  floors: z.array(FeedbackFloorSchema),
  rating: FeedbackRatingSchema.optional(),
  relation: FeedbackRelationSchema.optional(),
  rule: z.string().optional(),
  verdict: FeedbackVerdictSchema,
};

const FindingDraftSchema = z.object({ ...AssessedShape, kind: z.literal(FeedbackKind.Finding) });

const QuestionDraftSchema = z.object({ ...AssessedShape, kind: z.literal(FeedbackKind.Question) });

const NoteSchema = z.object({ ...StatedShape, kind: z.literal(FeedbackKind.Note) });

const ProposalSchema = z.object({ ...StatedShape, kind: z.literal(FeedbackKind.Proposal) });

/**
 * Defines feedback as it is drafted, before a severity has been rated.
 *
 * The schema admits no proposal, because a proposal is added only at the developer's request and
 * never by a review agent.
 */
export const FeedbackDraftSchema = z.discriminatedUnion('kind', [
  FindingDraftSchema,
  QuestionDraftSchema,
  NoteSchema,
]);

/**
 * Refuses a draft that types its authority as a preference while setting `failingInput`, as an
 * issue at `authority`.
 *
 * A failing input a triager flagged is unverified, so resolving such a draft by changing its
 * authority would let that flag turn a preference into a finding that can request changes. The
 * draft is refused instead.
 */
export const refuseUnverifiedPreference = (
  draft: Partial<Pick<z.infer<typeof FindingDraftSchema>, 'authority' | 'failingInput'>> &
    Pick<z.infer<typeof NoteSchema>, 'path' | 'summary'>,
  context: z.RefinementCtx,
): void => {
  switch (draft.authority) {
    case FeedbackAuthority.Preference:
      if (draft.failingInput === true) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            `${draft.path} "${draft.summary}" types authority as a preference ` +
            'while setting failingInput.',
          path: ['authority'],
        });
      }
      break;
    case FeedbackAuthority.Repo:
    case FeedbackAuthority.Request:
    case undefined:
      break;
  }
};

/**
 * Defines feedback as it is drafted, refusing a finding or a question that
 * {@link refuseUnverifiedPreference} refuses: one that types its authority as a preference while
 * setting `failingInput`.
 */
export const CheckedFeedbackDraftSchema = FeedbackDraftSchema.superRefine(
  refuseUnverifiedPreference,
);

/**
 * Defines feedback once it is rated, where a finding or a question carries a severity and a note or
 * a proposal carries none.
 */
export const FeedbackItemSchema = z.discriminatedUnion('kind', [
  FindingDraftSchema.extend({ severity: FeedbackSeveritySchema }),
  QuestionDraftSchema.extend({ severity: FeedbackSeveritySchema }),
  NoteSchema,
  ProposalSchema,
]);

/**
 * Defines a composed review as its items file stores it: the items alone, or the items beside the
 * lead section the review opens with.
 *
 * A file with no lead section is refused where any of its items carries a relation to the lead.
 */
export const ComposedReviewFileSchema = z
  .union([
    z.array(FeedbackItemSchema),
    z.object({ items: z.array(FeedbackItemSchema), lead: ReviewLeadSchema }),
  ])
  .transform((file): { readonly items: FeedbackItemRecord[]; readonly lead?: ReviewLead } =>
    Array.isArray(file) ? { items: file } : file,
  )
  .superRefine((file, context) => {
    if (file.lead !== undefined) {
      return;
    }
    for (const { line, path, relationToLead, summary } of file.items) {
      if (relationToLead !== undefined) {
        const place = line === undefined ? path : `${path}:${line}`;
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${place} "${summary}" carries relationToLead, but the file has no lead.`,
        });
      }
    }
  });
