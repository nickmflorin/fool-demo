import { z } from 'zod';

import type { PlanDate } from './types.mts';

import { PlanIssueKind, PlanIssueReason, PlanIssueState } from '../../../config/plans.mts';

import { PlanDatePattern } from './constants.mts';

/**
 * Defines a plan date as a stored facts or run file carries it.
 */
export const PlanDateSchema = z.custom<PlanDate>(
  value => typeof value === 'string' && PlanDatePattern.test(value),
);

export const PlanNumberSchema = z.number().int().positive();

/**
 * Defines a commit that touched a path, as the git log reports it.
 */
export const PlanCommitSchema = z.object({
  body: z.string(),
  date: PlanDateSchema,
  sha: z.string().min(1),
  subject: z.string(),
});

/**
 * Defines a GitHub issue or pull request read for a plan, as GitHub reports it.
 */
export const PlanIssueSchema = z.object({
  body: z.string(),
  kind: z.nativeEnum(PlanIssueKind),
  milestone: z.object({ number: PlanNumberSchema, title: z.string() }).nullable(),
  number: PlanNumberSchema,
  state: z.nativeEnum(PlanIssueState),
  stateReason: z.string().nullable(),
  subIssues: z.array(PlanNumberSchema).readonly(),
  title: z.string(),
});

/**
 * Defines an open pull request with the paths it changes, as GitHub reports it.
 */
export const PlanPullRequestSchema = z.object({
  baseRefName: z.string(),
  body: z.string(),
  closingIssues: z.array(PlanNumberSchema).readonly(),
  headRefName: z.string(),
  isDraft: z.boolean(),
  number: PlanNumberSchema,
  paths: z.array(z.string()).readonly(),
  title: z.string(),
});

/**
 * Defines an issue gathered into a plan's facts with the reasons it was gathered, as the facts
 * file stores it.
 */
export const PlanGatheredIssueSchema = PlanIssueSchema.extend({
  reasons: z.array(z.nativeEnum(PlanIssueReason)).readonly(),
});

/**
 * Defines a plan's facts as a stored facts file carries them.
 */
export const PlanFactsSchema = z.object({
  base: z.string().min(1),
  candidateIssues: z.array(PlanIssueSchema).readonly().default([]),
  commitId: z.string().min(1),
  date: PlanDateSchema,
  droppedSearchTermCount: z.number().int().nonnegative().default(0),
  isIssueSearchTruncated: z.boolean().default(false),
  issues: z.array(PlanGatheredIssueSchema).readonly(),
  paths: z.array(z.string()).readonly(),
  pullRequests: z.array(PlanPullRequestSchema).readonly(),
});
