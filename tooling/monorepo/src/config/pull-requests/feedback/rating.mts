import type { FeedbackAuthority } from '../../../model/github/reviews/feedback/model.mts';

/**
 * Defines every {@link FeedbackSeverity}, ordered from the least to the most serious.
 */
export const FeedbackSeverities = ['nit', 'fix', 'blocking'] as const;

/**
 * Defines the severity rung a feedback item is rated at.
 */
export type FeedbackSeverity = (typeof FeedbackSeverities)[number];

/**
 * Resolves the rank of a severity on {@link FeedbackSeverities}, where a higher rank is more
 * serious.
 */
export const feedbackSeverityRankOf = (severity: FeedbackSeverity): number =>
  FeedbackSeverities.indexOf(severity);

type BandsOf<Ladder extends readonly FeedbackSeverity[]> = Ladder extends readonly [
  infer Low extends FeedbackSeverity,
  ...infer Higher extends readonly FeedbackSeverity[],
]
  ? BandsOf<Higher> | { readonly max: Higher[number] | Low; readonly min: Low }
  : never;

/**
 * Defines a range of severities whose minimum is no more serious than its maximum.
 */
export type FeedbackSeverityBand = BandsOf<typeof FeedbackSeverities>;

/**
 * Defines the badge text that labels a review comment with its severity.
 */
export const FeedbackSeverityBadges = {
  blocking: '[🔴 blocking]',
  fix: '[🟠 fix]',
  nit: '[🔵 nit]',
} as const satisfies Record<FeedbackSeverity, string>;

/**
 * Defines the badge text that labels a review comment as a proposal.
 */
export const FeedbackProposalBadge = '[⚪ proposal]';

/**
 * Defines every badge a published feedback item can open with.
 */
export const FeedbackPublishedBadges = [
  ...Object.values(FeedbackSeverityBadges),
  FeedbackProposalBadge,
] as const;

/**
 * Defines every {@link FeedbackLikelihood}, from the most to the least likely.
 */
export const FeedbackLikelihoods = ['certain', 'likely', 'possible', 'rare'] as const;

/**
 * Defines how likely the problem a finding names is to occur.
 */
export type FeedbackLikelihood = (typeof FeedbackLikelihoods)[number];

/**
 * Defines every {@link FeedbackImpact}, from the most to the least serious.
 */
export const FeedbackImpacts = ['critical', 'high', 'medium', 'low', 'none'] as const;

/**
 * Defines how serious the consequence of a finding's problem is.
 */
export type FeedbackImpact = (typeof FeedbackImpacts)[number];

/**
 * Defines the severity each impact and likelihood pair rates.
 */
export const FeedbackSeverityGrid = {
  critical: { certain: 'blocking', likely: 'blocking', possible: 'blocking', rare: 'fix' },
  high: { certain: 'blocking', likely: 'blocking', possible: 'fix', rare: 'fix' },
  low: { certain: 'nit', likely: 'nit', possible: 'nit', rare: 'nit' },
  medium: { certain: 'fix', likely: 'fix', possible: 'fix', rare: 'nit' },
  none: { certain: 'nit', likely: 'nit', possible: 'nit', rare: 'nit' },
} as const satisfies Record<FeedbackImpact, Record<FeedbackLikelihood, FeedbackSeverity>>;

/**
 * Defines the lowest severity a finding in a floor class is rated at.
 */
export const FeedbackFloorSeverity = 'fix' as const satisfies FeedbackSeverity;

/**
 * Defines the ceiling on the severity of a finding that affects a category.
 */
export interface FeedbackAffectCap {
  /**
   * The impact at which the ceiling does not apply.
   */
  readonly exemptImpact: FeedbackImpact;
  readonly severity: FeedbackSeverity;
}

/**
 * Defines every category a finding's problem can affect, each of which {@link FeedbackAffects}
 * maps to its severity cap.
 */
export const FeedbackAffect = Object.freeze({
  Ci: 'ci',
  Codebase: 'codebase',
  Cost: 'cost',
  User: 'user',
  Workflow: 'workflow',
} as const);

/**
 * Defines what the problem a finding names affects.
 */
export type FeedbackAffect = (typeof FeedbackAffect)[keyof typeof FeedbackAffect];

/**
 * Defines the {@link FeedbackAffectCap} each category sets, or null where it sets none.
 */
export const FeedbackAffects = {
  ci: { cap: { exemptImpact: 'critical', severity: 'fix' } },
  codebase: { cap: { exemptImpact: 'critical', severity: 'fix' } },
  cost: { cap: null },
  user: { cap: null },
  workflow: { cap: { exemptImpact: 'critical', severity: 'fix' } },
} as const satisfies Record<FeedbackAffect, { readonly cap: FeedbackAffectCap | null }>;

/**
 * Defines the retired values of the old single `party` field, which review ledgers already stored
 * on disk still carry.
 */
export const LegacyParty = Object.freeze({
  Cost: 'cost',
  Developer: 'developer',
  User: 'user',
} as const);

/**
 * Defines a retired value of the old single `party` field.
 */
export type LegacyParty = (typeof LegacyParty)[keyof typeof LegacyParty];

/**
 * Defines the {@link FeedbackAffect} that each {@link LegacyParty} is read as.
 *
 * Review ledgers already stored on disk hold items with a `party` value, which the current schema
 * no longer accepts, so a reader maps it through this table to the affects value it stands for.
 */
export const LegacyPartyAffects = {
  cost: FeedbackAffect.Cost,
  developer: FeedbackAffect.Codebase,
  user: FeedbackAffect.User,
} as const satisfies Record<LegacyParty, FeedbackAffect>;

/**
 * Defines the severity a non-defect starts at, by the authority its feedback rests on.
 */
export const FeedbackAuthoritySeverities = {
  preference: 'nit',
  repo: 'fix',
  request: 'fix',
} as const satisfies Record<FeedbackAuthority, FeedbackSeverity>;

/**
 * Defines the badge text that labels a review comment with its likelihood.
 */
export const FeedbackLikelihoodBadges = {
  certain: '🎯 certain',
  likely: '📈 likely',
  possible: '🎲 possible',
  rare: '🧊 rare',
} as const satisfies Record<FeedbackLikelihood, string>;

/**
 * Defines the badge text that labels a review comment with its impact.
 */
export const FeedbackImpactBadges = {
  critical: '💥 critical',
  high: '🔶 high',
  low: '🔹 low',
  medium: '🔸 medium',
  none: '⚪ none',
} as const satisfies Record<FeedbackImpact, string>;

/**
 * Defines the badge text that labels a review comment with what it affects.
 */
export const FeedbackAffectBadges = {
  ci: '⚙️ ci',
  codebase: '📚 codebase',
  cost: '💸 cost',
  user: '👤 user',
  workflow: '🛠️ workflow',
} as const satisfies Record<FeedbackAffect, string>;
