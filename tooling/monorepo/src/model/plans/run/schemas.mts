import { z } from 'zod';

import {
  PlanIssueTemplate,
  PlanReferenceKind,
  PlanReorganizationKind,
  PlanTickedScope,
  PlanVerdictKind,
} from '../../../config/plans.mts';
import { PlanFactsSchema, PlanNumberSchema } from '../facts/index.mts';

/**
 * Defines one verdict as a judging agent writes it to its output file.
 */
export const PlanVerdictSchema = z
  .object({
    evidence: z.array(z.string()).readonly(),
    id: z.string().min(1),
    landed: z.string().optional(),
    pullRequests: z.array(z.number().int().positive()).readonly(),
    reason: z.string().optional(),
    remaining: z.string().optional(),
    verdict: z.nativeEnum(PlanVerdictKind),
  })
  .refine(
    ({ reason = '', verdict }): boolean => {
      switch (verdict) {
        case PlanVerdictKind.Done:
        case PlanVerdictKind.Holds:
        case PlanVerdictKind.NonCode:
        case PlanVerdictKind.Open:
        case PlanVerdictKind.Partial:
          return true;
        case PlanVerdictKind.Stale:
        case PlanVerdictKind.Superseded:
          return reason.trim() !== '';
      }
    },
    { message: 'A stale or superseded verdict needs a reason.', path: ['reason'] },
  );

/**
 * Defines a judging agent's output file as the agent writes it.
 */
export const PlanJudgeFileSchema = z.object({
  verdicts: z.array(PlanVerdictSchema).readonly(),
});

/**
 * Defines one review of a proposed verdict as a refuting agent writes it to its output file.
 */
export const PlanReviewSchema = z.object({
  id: z.string().min(1),
  reason: z.string(),
  refuted: z.boolean(),
});

/**
 * Defines a refuting agent's output file as the agent writes it.
 */
export const PlanRefuteFileSchema = z.object({
  reviews: z.array(PlanReviewSchema).readonly(),
});

const PlanProposedIssueSchema = z.object({
  body: z.string().min(1),
  milestone: PlanNumberSchema,
  template: z.nativeEnum(PlanIssueTemplate),
  title: z.string().min(1),
});

/**
 * Defines a candidate the analyst judges to belong to the plan, as its verdict file gives it.
 */
export const PlanAnalysisRelatedSchema = z.object({
  number: PlanNumberSchema,
  reason: z.string().min(1),
});

/**
 * Defines the issues the analyst proposes to file for a page's open items that no open issue
 * covers, as its verdict file gives them.
 */
export const PlanAnalysisCoverageSchema = z.object({
  issues: z
    .array(PlanProposedIssueSchema.extend({ items: z.array(z.string().min(1)).min(1).readonly() }))
    .readonly(),
  page: z.string().min(1),
});

const PlanCriterionNumbersSchema = z.array(z.number().int().positive()).readonly();

/**
 * Defines a plan reference a split repoints to one of its new issues, as the analyst's verdict
 * file gives it.
 */
export const PlanAnalysisReferenceSchema = z.object({
  kind: z.nativeEnum(PlanReferenceKind),
  page: z.string().min(1),
  remainder: z.number().int().positive(),
});

/**
 * Defines a split of a partly done open issue into the issue narrowed to what landed and new
 * issues for the rest, as the analyst's verdict file gives it.
 */
export const PlanAnalysisSplitSchema = z.object({
  issue: PlanNumberSchema,
  keptCriteria: PlanCriterionNumbersSchema,
  kind: z.literal(PlanReorganizationKind.Split),
  narrowed: z.object({ body: z.string().min(1), title: z.string().min(1) }),
  references: z.array(PlanAnalysisReferenceSchema).readonly(),
  remainder: z
    .array(PlanProposedIssueSchema.extend({ criteria: PlanCriterionNumbersSchema }))
    .min(1)
    .readonly(),
});

/**
 * Defines an open issue the analyst flags for the open pull request that closes or covers it, as
 * its verdict file gives it.
 */
export const PlanAnalysisFlaggedSchema = z.object({
  issue: PlanNumberSchema,
  kind: z.literal(PlanReorganizationKind.Flagged),
  pullRequest: PlanNumberSchema,
  reason: z.string().min(1),
});

/**
 * Defines the analyst's reorganization of one open issue, as its verdict file gives it.
 */
export const PlanAnalysisReorganizationSchema = z.discriminatedUnion('kind', [
  PlanAnalysisFlaggedSchema,
  PlanAnalysisSplitSchema,
]);

/**
 * Defines a page the analyst ranks as next work, with its reason, as its verdict file gives it.
 */
export const PlanAnalysisNextSchema = z.object({
  page: z.string().min(1),
  reason: z.string().min(1),
});

/**
 * Defines the analyst's output file as the analyst writes it.
 */
export const PlanAnalysisFileSchema = z.object({
  coverage: z.array(PlanAnalysisCoverageSchema).readonly(),
  next: z.array(PlanAnalysisNextSchema).readonly(),
  related: z.array(PlanAnalysisRelatedSchema).readonly(),
  reorganization: z.array(PlanAnalysisReorganizationSchema).readonly(),
});

/**
 * Defines one batch of a run as the run record stores it.
 */
export const PlanRunBatchSchema = z.object({
  briefFile: z.string().min(1),
  ids: z.array(z.string()).readonly(),
  outputFile: z.string().min(1),
});

/**
 * Defines a refuting batch as the run record stores it, with the proposed verdicts it was handed to
 * refute.
 */
export const PlanRunRefuteBatchSchema = PlanRunBatchSchema.extend({
  proposals: z.array(PlanVerdictSchema).readonly(),
});

/**
 * Defines a run as its record file stores it between the modes of the run.
 */
export const PlanRunSchema = z.object({
  analysisFacts: PlanFactsSchema.nullable().default(null),
  analysisPartials: z.array(z.string()).readonly().nullable().default(null),
  facts: PlanFactsSchema,
  isFullDepth: z.boolean(),
  judge: z.array(PlanRunBatchSchema).readonly(),
  pageFilters: z.array(z.string()).readonly(),
  planPath: z.string().min(1),
  refute: z.array(PlanRunRefuteBatchSchema).readonly(),
  tickedScope: z.nativeEnum(PlanTickedScope),
});
