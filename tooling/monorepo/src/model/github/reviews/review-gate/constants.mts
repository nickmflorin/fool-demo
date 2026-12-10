import { FeedbackReviewEvent, FeedbackSourceKind } from '../feedback/index.mts';

import { Outcome } from './outcome.mts';

/**
 * Defines the login under which the reviews API reports the GitHub Action's bot.
 */
export const BotLogin = 'claude[bot]';

/**
 * Defines the source that attributes every item the gate produces to its own bot identity.
 */
export const GateSource = Object.freeze({ identity: BotLogin, kind: FeedbackSourceKind.Bot });

/**
 * Defines the gate's outcome for each review event its findings lead to.
 */
export const OutcomeByReviewEvent = {
  [FeedbackReviewEvent.Approve]: Outcome.Clean,
  [FeedbackReviewEvent.RequestChanges]: Outcome.Changes,
} as const satisfies Record<FeedbackReviewEvent, Outcome>;
