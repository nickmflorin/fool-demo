import { z } from 'zod';

import type { FeedbackSeverityBand } from '../../../../config/pull-requests/feedback/rating.mts';

import {
  FeedbackAffect,
  FeedbackImpacts,
  FeedbackLikelihoods,
  FeedbackSeverities,
  feedbackSeverityRankOf,
} from '../../../../config/pull-requests/feedback/rating.mts';

/**
 * Defines a severity as a feedback record carries it, one rung of {@link FeedbackSeverities}.
 */
export const FeedbackSeveritySchema = z.enum(FeedbackSeverities);

/**
 * Defines a likelihood as a feedback record carries it, one of {@link FeedbackLikelihoods}.
 */
export const FeedbackLikelihoodSchema = z.enum(FeedbackLikelihoods);

/**
 * Defines an impact as a feedback record carries it, one of {@link FeedbackImpacts}.
 */
export const FeedbackImpactSchema = z.enum(FeedbackImpacts);

/**
 * Defines the rating a defect carries as a feedback record stores it, one impact and one
 * likelihood.
 */
export const FeedbackRatingSchema = z.object({
  impact: FeedbackImpactSchema,
  likelihood: FeedbackLikelihoodSchema,
});

/**
 * Defines one value of a feedback record's `affects`, one of {@link FeedbackAffect}.
 */
export const FeedbackAffectSchema = z.nativeEnum(FeedbackAffect);

/**
 * Defines what grounds a finding or a question.
 */
export const FeedbackAuthority = Object.freeze({
  Preference: 'preference',
  Repo: 'repo',
  /**
   * The authority of an item the developer asked for when invoking the review, whatever rule
   * backs it.
   */
  Request: 'request',
} as const);

export type FeedbackAuthority = (typeof FeedbackAuthority)[keyof typeof FeedbackAuthority];

/**
 * Defines an authority as a feedback record carries it, one of {@link FeedbackAuthority}.
 */
export const FeedbackAuthoritySchema = z.nativeEnum(FeedbackAuthority);

/**
 * Defines the standing a finding holds with respect to refutation.
 */
export const FeedbackVerdict = Object.freeze({
  Confirmed: 'confirmed',
  Contested: 'contested',
  Latent: 'latent',
  /**
   * The verdict of a finding a refuter disproved.
   *
   * The finding still posts, labelled as refuted, because a review posts every finding it formed,
   * and it never counts toward the review's event.
   */
  Refuted: 'refuted',
  Unrefuted: 'unrefuted',
} as const);

export type FeedbackVerdict = (typeof FeedbackVerdict)[keyof typeof FeedbackVerdict];

/**
 * Defines a verdict as a feedback record carries it, one of {@link FeedbackVerdict}.
 */
export const FeedbackVerdictSchema = z.nativeEnum(FeedbackVerdict);

/**
 * Defines what a piece of feedback is, which decides whether it is rated with a severity.
 */
export const FeedbackKind = Object.freeze({
  Finding: 'finding',
  Note: 'note',
  /**
   * A suggestion to do something a different way, which the developer asks for and no review agent
   * produces.
   */
  Proposal: 'proposal',
  Question: 'question',
} as const);

export type FeedbackKind = (typeof FeedbackKind)[keyof typeof FeedbackKind];

/**
 * Defines a kind as a feedback record carries it, one of {@link FeedbackKind}.
 */
export const FeedbackKindSchema = z.nativeEnum(FeedbackKind);

/**
 * Defines the classes of finding that are never rated below {@link FeedbackFloorSeverity}.
 */
export const FeedbackFloor = Object.freeze({
  DocumentationUntrue: 'documentation-untrue',
  ErrorSwallowed: 'error-swallowed',
  FiniteBranchingUnchecked: 'finite-branching-unchecked',
  Performance: 'performance',
  UntrustedAssertion: 'untrusted-assertion',
} as const);

export type FeedbackFloor = (typeof FeedbackFloor)[keyof typeof FeedbackFloor];

/**
 * Defines a floor class as a feedback record carries it, one of {@link FeedbackFloor}.
 */
export const FeedbackFloorSchema = z.nativeEnum(FeedbackFloor);

/**
 * Defines the band of severities a finding's rating is clamped to before its floors and affects cap
 * apply, as a classification supplies it.
 */
export const FeedbackSeverityBandSchema = z
  .object({ max: FeedbackSeveritySchema, min: FeedbackSeveritySchema })
  .readonly()
  .refine(
    (band): band is FeedbackSeverityBand =>
      feedbackSeverityRankOf(band.min) <= feedbackSeverityRankOf(band.max),
  );

/**
 * Defines the kinds of party a piece of feedback can originate from.
 */
export const FeedbackSourceKind = Object.freeze({
  Bot: 'bot',
  BuiltIn: 'built-in',
  Human: 'human',
  Own: 'own',
  /**
   * The developer, as the party of an item asked for directly with no review behind it.
   */
  Request: 'request',
  ThirdParty: 'third-party',
  Unknown: 'unknown',
} as const);

export type FeedbackSourceKind = (typeof FeedbackSourceKind)[keyof typeof FeedbackSourceKind];

/**
 * Defines the source a piece of feedback is attributed to.
 */
export const FeedbackSourceSchema = z.object({
  identity: z.string().min(1),
  kind: z.nativeEnum(FeedbackSourceKind),
  link: z.string().url().optional(),
});

export type FeedbackSource = z.infer<typeof FeedbackSourceSchema>;

/**
 * Defines the ways a feedback item relates to another subject: it duplicates it or contradicts it.
 */
export const FeedbackRelationKind = Object.freeze({
  Contradicts: 'contradicts',
  Duplicate: 'duplicate',
} as const);

export type FeedbackRelationKind = (typeof FeedbackRelationKind)[keyof typeof FeedbackRelationKind];

/**
 * Defines a relation as a feedback record carries it, a {@link FeedbackRelationKind} and the target
 * it holds toward.
 */
export const FeedbackRelationSchema = z.object({
  kind: z.nativeEnum(FeedbackRelationKind),
  target: z.string().min(1),
});

export type FeedbackRelation = z.infer<typeof FeedbackRelationSchema>;

/**
 * Defines how a feedback item stands toward the direction-setting finding a review leads with.
 */
export const FeedbackRelationToLead = Object.freeze({
  HoldsEitherWay: 'holds-either-way',
  IsLead: 'is-lead',
  MootIfAdopted: 'moot-if-adopted',
} as const);

export type FeedbackRelationToLead =
  (typeof FeedbackRelationToLead)[keyof typeof FeedbackRelationToLead];

/**
 * Defines a relation to the lead as a feedback record carries it, one of
 * {@link FeedbackRelationToLead}.
 */
export const FeedbackRelationToLeadSchema = z.nativeEnum(FeedbackRelationToLead);

/**
 * Defines a review's lead section, the direction-setting finding its body opens with, as a
 * composed review file and a ledger round store it.
 */
export const ReviewLeadSchema = z.object({ body: z.string().trim().min(1) });

export type ReviewLead = z.infer<typeof ReviewLeadSchema>;

/**
 * Defines the grounds on which a stated severity is refused.
 */
export const FeedbackSeverityRefusalReason = Object.freeze({
  Disagrees: 'disagrees',
  OutsideBand: 'outside-band',
  UnknownClassification: 'unknown-classification',
} as const);

export type FeedbackSeverityRefusalReason =
  (typeof FeedbackSeverityRefusalReason)[keyof typeof FeedbackSeverityRefusalReason];
