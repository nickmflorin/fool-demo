import type { ClassifiedRoundPlan, ReviewableClassifiedPlan } from '../preflight/types.mts';
import type { RoundPlan } from '../types.mts';

import { ReviewEvent } from '../ledger/index.mts';
import { PreflightRefusal } from '../preflight/constants.mts';

/**
 * Defines the standing verdict of the viewer's own review on a pull request.
 */
export const ViewerVerdict = Object.freeze({
  Approved: 'APPROVED',
  ChangesRequested: 'CHANGES_REQUESTED',
  DismissedStale: 'DISMISSED_STALE',
} as const);

export type ViewerVerdict = (typeof ViewerVerdict)[keyof typeof ViewerVerdict];

/**
 * Defines what the viewer's pending review on a pull request holds.
 */
export const ViewerPending = Object.freeze({
  HumanNotes: 'human-notes',
  None: 'none',
  ReviewItems: 'review-items',
} as const);

export type ViewerPending = (typeof ViewerPending)[keyof typeof ViewerPending];

/**
 * Defines the highest severity among the findings a review produced.
 */
export const FindingsTier = Object.freeze({
  Blocking: 'blocking',
  Fix: 'fix',
  Nit: 'nit',
  None: 'none',
} as const);

export type FindingsTier = (typeof FindingsTier)[keyof typeof FindingsTier];

/**
 * Defines the round actions that carry neither a {@link WithholdReason} nor a review event.
 */
export const PlainRoundAction = Object.freeze({
  ApproveOrAsk: 'approve-or-ask',
  Ask: 'ask',
  ExtendPending: 'extend-pending',
  FirstRound: 'first-round',
  /**
   * The action of a standing approval that meets only nits, which posts them in a review that
   * approves again, because a review posts every finding it formed.
   */
  ReApprove: 're-approve',
  Refuse: 'refuse',
  ReReviewRound: 're-review-round',
  RouteToIssueOrReply: 'route-to-issue-or-reply',
} as const);

export type PlainRoundAction = (typeof PlainRoundAction)[keyof typeof PlainRoundAction];

/**
 * Defines the round actions that carry a {@link WithholdReason}.
 */
export const ReasonedRoundAction = Object.freeze({
  LedgerOnly: 'ledger-only',
  Withhold: 'withhold',
} as const);

export type ReasonedRoundAction = (typeof ReasonedRoundAction)[keyof typeof ReasonedRoundAction];

/**
 * Defines the round actions that submit a review requesting changes.
 */
export const EventRoundAction = Object.freeze({
  RequestChanges: 'request-changes',
  SupersedeApproval: 'supersede-approval',
  SupplementBlocking: 'supplement-blocking',
} as const);

export type EventRoundAction = (typeof EventRoundAction)[keyof typeof EventRoundAction];

/**
 * Defines the kind of diff a pull request has against the round its review ledger last stored.
 */
export const PreflightDiff = Object.freeze({
  Changed: 'changed',
  Empty: 'empty',
  Rebased: 'rebased',
} as const);

export type PreflightDiff = (typeof PreflightDiff)[keyof typeof PreflightDiff];

/**
 * Defines the kinds of verdict a review preflight reaches on the next round.
 */
export const PreflightPlanKind = Object.freeze({
  EmptyDiff: 'empty-diff',
  Proceed: 'proceed',
  RebaseOnly: 'rebase-only',
  Refuse: 'refuse',
} as const);

export type PreflightPlanKind = (typeof PreflightPlanKind)[keyof typeof PreflightPlanKind];

/**
 * Defines whether a round a review preflight lets proceed is the pull request's first review or a
 * re-review.
 */
export const PreflightRoundKind = Object.freeze({
  FirstRound: 'first-round',
  ReReview: 're-review',
} as const);

export type PreflightRoundKind = (typeof PreflightRoundKind)[keyof typeof PreflightRoundKind];

/**
 * Defines the plan that refuses a round because the head moved while the pull request is not
 * ready for review.
 */
export const HeadMovedRefusePlan: ReviewableClassifiedPlan = {
  action: PlainRoundAction.Refuse,
  refusal: PreflightRefusal.HeadMovedNotReady,
};

/**
 * Defines the plan that refuses a round because the viewer's review was dismissed as stale while
 * the pull request is not ready for review.
 */
export const DismissedRefusePlan: ReviewableClassifiedPlan = {
  action: PlainRoundAction.Refuse,
  refusal: PreflightRefusal.DismissedNotReady,
};

/**
 * Defines the plan that refuses a round because the viewer's pending review holds notes a person
 * wrote.
 */
export const HumanNotesRefusePlan: ReviewableClassifiedPlan = {
  action: PlainRoundAction.Refuse,
  refusal: PreflightRefusal.HumanNotesPending,
};

/**
 * Defines the plan that refuses a round on a draft pull request that already carries the viewer's
 * verdict.
 */
export const DraftVerdictRefusePlan: ReviewableClassifiedPlan = {
  action: PlainRoundAction.Refuse,
  refusal: PreflightRefusal.VerdictOnDraft,
};

/**
 * Defines the plan of a round that reviews the pull request again after an earlier round.
 */
export const ReReviewPlan: ReviewableClassifiedPlan = { action: PlainRoundAction.ReReviewRound };

/**
 * Defines the plan of the pull request's first review round.
 */
export const FirstRoundPlan: ReviewableClassifiedPlan = { action: PlainRoundAction.FirstRound };

/**
 * Defines the plan that submits the round's findings in a review requesting changes.
 */
export const RequestChangesPlan: ReviewableClassifiedPlan = {
  action: EventRoundAction.RequestChanges,
  event: ReviewEvent.RequestChanges,
};

/**
 * Defines the plan that posts the round's findings in a review that approves again.
 */
export const ReApprovePlan: ReviewableClassifiedPlan = {
  action: PlainRoundAction.ReApprove,
  event: ReviewEvent.Approve,
};

/**
 * Defines the plan that routes the round's findings to an issue or a reply.
 */
export const RouteToIssueOrReplyPlan = {
  action: PlainRoundAction.RouteToIssueOrReply,
} as const satisfies ClassifiedRoundPlan;

/**
 * Defines the preflight round kind of each action that lets a round proceed.
 */
export const PreflightRoundKindOfAction = {
  [EventRoundAction.RequestChanges]: PreflightRoundKind.ReReview,
  [EventRoundAction.SupersedeApproval]: PreflightRoundKind.ReReview,
  [EventRoundAction.SupplementBlocking]: PreflightRoundKind.ReReview,
  [PlainRoundAction.ApproveOrAsk]: PreflightRoundKind.ReReview,
  [PlainRoundAction.Ask]: PreflightRoundKind.ReReview,
  [PlainRoundAction.ExtendPending]: PreflightRoundKind.ReReview,
  [PlainRoundAction.FirstRound]: PreflightRoundKind.FirstRound,
  [PlainRoundAction.ReApprove]: PreflightRoundKind.ReReview,
  [PlainRoundAction.ReReviewRound]: PreflightRoundKind.ReReview,
  [PlainRoundAction.RouteToIssueOrReply]: PreflightRoundKind.ReReview,
  [ReasonedRoundAction.LedgerOnly]: PreflightRoundKind.ReReview,
  [ReasonedRoundAction.Withhold]: PreflightRoundKind.ReReview,
} as const satisfies Record<
  Exclude<RoundPlan['action'], typeof PlainRoundAction.Refuse>,
  PreflightRoundKind
>;
