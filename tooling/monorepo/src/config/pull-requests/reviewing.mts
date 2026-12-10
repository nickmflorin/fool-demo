import type { FeedbackPublishedBadges, FeedbackSeverity } from './feedback/rating.mts';

import {
  FeedbackProposalBadge,
  FeedbackSeverities,
  FeedbackSeverityBadges,
} from './feedback/rating.mts';

/**
 * Defines the severity badges a review publishes, and the rung each one stands for.
 *
 * A badge whose icon or name drifts from the ladder is worse than no badge: the author reads the
 * icon and takes the weight from it, so an icon that disagrees with the severity the reviewer
 * approved misreports the review.
 */
export const SeverityBadges = FeedbackSeverities.toReversed().map(rung => ({
  badge: FeedbackSeverityBadges[rung],
  rung,
}));

export type SeverityBadge = (typeof SeverityBadges)[number];

const UnratedBadgeMeanings = {
  [FeedbackProposalBadge]: 'a proposal',
} as const satisfies Record<
  Exclude<
    (typeof FeedbackPublishedBadges)[number],
    (typeof FeedbackSeverityBadges)[FeedbackSeverity]
  >,
  string
>;

/**
 * Defines every badge a review publishes, each beside the meaning it stands for.
 */
export const PublishedBadges = [
  ...SeverityBadges.map(({ badge, rung }) => ({ badge, meaning: `the "${rung}" rung` })),
  ...Object.entries(UnratedBadgeMeanings).map(([badge, meaning]) => ({ badge, meaning })),
];

/**
 * Defines the longest final message from a reviewer subagent that is checked against
 * {@link ReviewerErrorPatterns}.
 *
 * A real report is long prose that may quote an error phrase, while an error notice is short, so
 * only a short message is read as a possible error.
 */
export const ReviewerErrorMessageMaxLength = 400;

/**
 * Defines the phrases that mark a reviewer subagent's final message as an error notice rather than
 * a report.
 *
 * When a subagent ends on an error, such as an API error, a rate or usage limit, an overload or an
 * abort, the Claude Code harness leaves the error text as its final message. Counted as a report,
 * that text would release a review post no reviewer had settled.
 */
export const ReviewerErrorPatterns: readonly RegExp[] = [
  /^\s*API Error/iu,
  /^\s*Error:/iu,
  /^\s*rate limit/iu,
  /^\s*usage limit/iu,
  /^\s*limit reached/iu,
  /^\s*overloaded/iu,
  /^\s*request was aborted/iu,
  /^\s*interrupted by user/iu,
];
