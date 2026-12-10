import type { FeedbackSeverity } from '../../../../config/pull-requests/feedback/rating.mts';
import type { CompositionRecord, RoundPlan } from '../types.mts';
import type { SubmissionReportFields } from './types.mts';

import { CompositionPart, PartStatus } from '../../../../config/pull-requests/composition.mts';
import { GitHubPullRequestState, ReviewStateName } from '../../client/index.mts';
import { FeedbackReviewEvent } from '../feedback/index.mts';
import { PendingState, PostMode, PullRequestState, ReviewEvent } from '../ledger/index.mts';
import { PreflightRefusal } from '../preflight/constants.mts';
import {
  EventRoundAction,
  FindingsTier,
  PlainRoundAction,
  ReasonedRoundAction,
  ViewerVerdict,
} from '../review-state/index.mts';

/**
 * Defines how a review submission run ended.
 */
export const SubmissionOutcome = Object.freeze({
  Ask: 'ask',
  EmptyDiff: 'empty-diff',
  LedgerOnly: 'ledger-only',
  Pending: 'pending',
  Posted: 'posted',
  Rebased: 'rebased',
  Refused: 'refused',
  Routed: 'routed',
  Withheld: 'withheld',
} as const);

export type SubmissionOutcome = (typeof SubmissionOutcome)[keyof typeof SubmissionOutcome];

/**
 * Defines why a review submission was refused.
 */
export const SubmissionRefusal = Object.freeze({
  CommentOnPeer: 'comment-on-peer',
  /**
   * A dismissed review of the viewer's, on a pull request whose head has not moved and that is not
   * ready for another round.
   */
  DismissedNotReady: 'dismissed-not-ready',
  /**
   * A review with findings that are all still in flight from an earlier post, so that its body
   * renders empty.
   */
  EmptyBody: 'empty-body',
  /**
   * A review event the caller named that differs from the event the round's plan derives.
   */
  EventDisagreesWithPlan: 'event-disagrees-with-plan',
  /**
   * A review event the caller named for a post mode that submits no review.
   */
  EventWithoutSubmit: 'event-without-submit',
  HeadMovedNotReady: 'head-moved-not-ready',
  HumanNotesPending: 'human-notes-pending',
  /**
   * A proposal in a self review round, the one kind of review a proposal is never posted on.
   */
  ProposalOnSelfReview: 'proposal-on-self-review',
  SubmitOnDraft: 'submit-on-draft',
  UnansweredItems: 'unanswered-items',
  VerdictOnDraft: 'verdict-on-draft',
  /**
   * An approval or a request for changes on the viewer's own pull request, which GitHub answers
   * with a 422.
   */
  VerdictOnOwnPullRequest: 'verdict-on-own-pull-request',
} as const);

export type SubmissionRefusal = (typeof SubmissionRefusal)[keyof typeof SubmissionRefusal];

/**
 * Defines the reads of a pull request a review submission makes before it plans its round.
 */
export const SubmissionRead = Object.freeze({
  Diff: 'diff',
  Feedback: 'feedback',
  ReviewState: 'review-state',
} as const);

export type SubmissionRead = (typeof SubmissionRead)[keyof typeof SubmissionRead];

/**
 * Defines the findings tier each feedback severity counts toward.
 */
export const FindingsTierOfSeverity = {
  blocking: FindingsTier.Blocking,
  fix: FindingsTier.Fix,
  nit: FindingsTier.Nit,
} as const satisfies Record<FeedbackSeverity, FindingsTier>;

/**
 * Defines the rank of each findings tier, higher for a more severe tier.
 */
export const FindingsTierRank = {
  [FindingsTier.Blocking]: 3,
  [FindingsTier.Fix]: 2,
  [FindingsTier.Nit]: 1,
  [FindingsTier.None]: 0,
} as const satisfies Record<FindingsTier, number>;

/**
 * Defines the concluded state each pull request state the client reports stands for, or null for a
 * pull request still open.
 */
export const ConcludedPullRequestStateOfClient = {
  [GitHubPullRequestState.Closed]: PullRequestState.Closed,
  [GitHubPullRequestState.Merged]: PullRequestState.Merged,
  [GitHubPullRequestState.Open]: null,
} as const satisfies Record<
  GitHubPullRequestState,
  null | typeof PullRequestState.Closed | typeof PullRequestState.Merged
>;

/**
 * Defines the verdict the viewer's review stands as for each review state GitHub reports, or null
 * for a state that carries no verdict.
 *
 * GitHub reports a dismissed review as dismissed alone, without the event it was submitted with or
 * whether a new push or a person dismissed it.
 */
export const ViewerVerdictOfReviewState = {
  [ReviewStateName.Approved]: ViewerVerdict.Approved,
  [ReviewStateName.ChangesRequested]: ViewerVerdict.ChangesRequested,
  [ReviewStateName.Commented]: null,
  [ReviewStateName.Dismissed]: ViewerVerdict.DismissedStale,
  [ReviewStateName.Pending]: null,
} as const satisfies Record<ReviewStateName, null | ViewerVerdict>;

/**
 * Defines the review event each submitted review state GitHub reports corresponds to.
 *
 * GitHub reports a dismissed review without the event it was submitted with, so a dismissed review
 * reads as a comment.
 */
export const ReviewEventOfReviewState = {
  [ReviewStateName.Approved]: ReviewEvent.Approve,
  [ReviewStateName.ChangesRequested]: ReviewEvent.RequestChanges,
  [ReviewStateName.Commented]: ReviewEvent.Comment,
  [ReviewStateName.Dismissed]: ReviewEvent.Comment,
} as const satisfies Record<Exclude<ReviewStateName, typeof ReviewStateName.Pending>, ReviewEvent>;

/**
 * Defines the review event each feedback review event is submitted as.
 */
export const ReviewEventOfFeedbackEvent = {
  [FeedbackReviewEvent.Approve]: ReviewEvent.Approve,
  [FeedbackReviewEvent.RequestChanges]: ReviewEvent.RequestChanges,
} as const satisfies Record<FeedbackReviewEvent, ReviewEvent>;

/**
 * Defines, for each pending state, whether an item in it joins a new review's items.
 */
export const IsPostableOfPendingState = {
  [PendingState.Drafted]: true,
  [PendingState.OnGithubPending]: true,
  [PendingState.Posting]: false,
  [PendingState.Withheld]: false,
} as const satisfies Record<PendingState, boolean>;

export const ReusesLiveRoundOfAction = {
  [EventRoundAction.RequestChanges]: false,
  [EventRoundAction.SupersedeApproval]: false,
  [EventRoundAction.SupplementBlocking]: false,
  [PlainRoundAction.ApproveOrAsk]: false,
  [PlainRoundAction.Ask]: false,
  [PlainRoundAction.ExtendPending]: true,
  [PlainRoundAction.FirstRound]: false,
  [PlainRoundAction.ReApprove]: false,
  [PlainRoundAction.Refuse]: false,
  [PlainRoundAction.ReReviewRound]: false,
  [PlainRoundAction.RouteToIssueOrReply]: false,
  [ReasonedRoundAction.LedgerOnly]: true,
  [ReasonedRoundAction.Withhold]: true,
} as const satisfies Record<RoundPlan['action'], boolean>;

export const OutcomeOfHeldAction = {
  [ReasonedRoundAction.LedgerOnly]: SubmissionOutcome.LedgerOnly,
  [ReasonedRoundAction.Withhold]: SubmissionOutcome.Withheld,
} as const satisfies Record<ReasonedRoundAction, SubmissionOutcome>;

export const OutcomeOfPostMode = {
  [PostMode.Pending]: SubmissionOutcome.Pending,
  [PostMode.Submit]: SubmissionOutcome.Posted,
} as const satisfies Record<typeof PostMode.Pending | typeof PostMode.Submit, SubmissionOutcome>;

/**
 * Defines the submission refusal each preflight refusal is reported as.
 */
export const SubmissionRefusalOfPreflightRefusal = {
  [PreflightRefusal.DismissedNotReady]: SubmissionRefusal.DismissedNotReady,
  [PreflightRefusal.HeadMovedNotReady]: SubmissionRefusal.HeadMovedNotReady,
  [PreflightRefusal.HumanNotesPending]: SubmissionRefusal.HumanNotesPending,
  [PreflightRefusal.VerdictOnDraft]: SubmissionRefusal.VerdictOnDraft,
} as const satisfies Record<PreflightRefusal, SubmissionRefusal>;

/**
 * Defines the value a submission report gives each field the run left unset.
 */
export const UnsetReportFields = {
  duplicates: { repaired: [], reported: [] },
  event: null,
  findings: [],
  foldedDuplicates: [],
  locationReadFailure: null,
  openEarlierFindings: 0,
  plan: null,
  postedItems: [],
  quarantinedPath: null,
  reviewId: null,
  round: null,
  unanswered: [],
  unplacedItems: [],
  withheldItems: [],
} as const satisfies SubmissionReportFields;

/**
 * Defines the kind of step a submission plans for its round.
 */
export const SubmissionStepKind = Object.freeze({
  Conclude: 'conclude',
  Post: 'post',
  Report: 'report',
} as const);

export type SubmissionStepKind = (typeof SubmissionStepKind)[keyof typeof SubmissionStepKind];

/**
 * Defines the line that opens the body of a review whose every finding is already posted on the
 * pull request.
 *
 * GitHub refuses to submit a review with an empty body, and the review's verdict still has to post
 * after a person has posted every finding by hand.
 */
export const AdoptedFindingsLead =
  'Every finding of this review is already posted on this pull request:';

/**
 * Defines the status of every composition part of a round whose composition was never recorded.
 */
export const PendingCompositionParts = {
  [CompositionPart.Defects]: PartStatus.Pending,
  [CompositionPart.Lenses]: PartStatus.Pending,
  [CompositionPart.Rules]: PartStatus.Pending,
} as const satisfies Record<CompositionPart, PartStatus>;

/**
 * Defines the composition a round reads as where none was recorded.
 */
export const UnrecordedComposition = {
  defectsSource: null,
  parts: PendingCompositionParts,
  unansweredQuestions: 0,
} as const satisfies CompositionRecord;

/**
 * Defines the post mode a submission uses where the caller names none, for a draft and for an open
 * pull request.
 */
export const DefaultPostModeOfState = {
  [PullRequestState.Draft]: PostMode.Pending,
  [PullRequestState.Open]: PostMode.Submit,
} as const satisfies Record<
  typeof PullRequestState.Draft | typeof PullRequestState.Open,
  typeof PostMode.Pending | typeof PostMode.Submit
>;
