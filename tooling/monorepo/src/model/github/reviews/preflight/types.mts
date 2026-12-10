import type { PreflightRefusal } from './constants.mts';
import type { PreflightReadError } from './errors.mts';
import type { PullRequestFeedbackInput } from '../feedback/index.mts';
import type {
  LedgerBusy,
  LedgerConflict,
  LedgerLockNotHeld,
  LedgerReadOnly,
  LedgerReconciliation,
  LedgerUnreadable,
  PendingItem,
  Sha,
} from '../ledger/index.mts';
import type { PatchIdReadError } from '../patch-id-delta/index.mts';
import type {
  PlainRoundAction,
  PreflightDiff,
  PreflightPlanKind,
  PreflightRoundKind,
} from '../review-state/index.mts';
import type {
  ReviewedPatchIds,
  ReviewStateFacts,
  ReviewSubmissionDependencies,
} from '../submission/index.mts';
import type { ReviewStateInput, RoundPlan } from '../types.mts';

/**
 * Defines the git and GitHub clients and the ledger dependencies a review preflight takes.
 */
export type ReviewPreflightDependencies = Pick<
  ReviewSubmissionDependencies,
  'git' | 'github' | 'ledger'
>;

/**
 * Defines the pull request a review preflight runs on, and whether the developer forced a
 * re-review.
 */
export interface PreflightRequest {
  readonly owner: string;
  readonly pullRequest: number;
  readonly repo: string;
  readonly reReview: boolean;
}

/**
 * Defines the files of a pull request whose patches changed, and those whose patches did not, since
 * the round its ledger last stored.
 */
export interface PreflightDelta {
  readonly changedFiles: readonly string[];
  readonly unchangedFiles: readonly string[];
}

/**
 * Defines what a review preflight plans from beside the kind of diff a pull request has against the
 * round its ledger last stored.
 */
export interface StoredDiffPlanOptions {
  readonly delta: PreflightDelta;
  readonly reviewStateOf: (facts: Pick<ReviewStateFacts, 'headMoved'>) => ReviewStateInput;
}

/**
 * Defines a preflight plan with the review state it was planned from.
 */
export type PlannedReviewState = Pick<PreflightReport, 'plan'> &
  Pick<PreflightState, 'reviewState'>;

/**
 * Defines what a preflight plan is decided from, by the kind of diff a pull request has against the
 * round its ledger last stored.
 */
export type PreflightPlanInput =
  | {
      readonly delta: PreflightDelta;
      readonly diff: typeof PreflightDiff.Changed;
      readonly reviewState: ReviewStateInput;
    }
  | {
      readonly delta?: never;
      readonly diff: typeof PreflightDiff.Empty;
      readonly reviewState?: never;
    }
  | {
      readonly delta?: never;
      readonly diff: typeof PreflightDiff.Rebased;
      readonly reviewState: ReviewStateInput;
    };

/**
 * Defines a round plan as the review state classifier decides it, where a refusal also carries the
 * reason for it.
 */
export type ClassifiedRoundPlan =
  | ReviewableClassifiedPlan
  | {
      readonly action: typeof PlainRoundAction.RouteToIssueOrReply;
      readonly event?: never;
      readonly reason?: never;
      readonly refusal?: never;
    };

/**
 * Defines a round plan as the review state classifier decides it for an open or draft pull request,
 * where a refusal also carries the reason for it.
 */
export type ReviewableClassifiedPlan =
  | (Exclude<
      RoundPlan,
      { readonly action: Exclude<PlainRoundAction, typeof PlainRoundAction.ReApprove> }
    > & { readonly refusal?: never })
  | {
      readonly action: Exclude<
        PlainRoundAction,
        | typeof PlainRoundAction.ReApprove
        | typeof PlainRoundAction.Refuse
        | typeof PlainRoundAction.RouteToIssueOrReply
      >;
      readonly event?: never;
      readonly reason?: never;
      readonly refusal?: never;
    }
  | {
      readonly action: typeof PlainRoundAction.Refuse;
      readonly event?: never;
      readonly reason?: never;
      readonly refusal: PreflightRefusal;
    };

/**
 * Defines a review preflight's verdict on the next round, with the action the review state
 * classifier chose and, on a refusal, the reason for it.
 */
export type PreflightPlan =
  | {
      readonly action: Exclude<RoundPlan['action'], typeof PlainRoundAction.Refuse>;
      readonly delta: PreflightDelta;
      readonly kind: typeof PreflightPlanKind.Proceed;
      readonly refusal?: never;
      readonly round: PreflightRoundKind;
    }
  | {
      readonly action: null;
      readonly delta?: never;
      readonly kind: typeof PreflightPlanKind.EmptyDiff;
      readonly refusal?: never;
      readonly round?: never;
    }
  | {
      readonly action: RoundPlan['action'];
      readonly delta?: never;
      readonly kind: typeof PreflightPlanKind.RebaseOnly;
      readonly refusal?: never;
      readonly round?: never;
    }
  | {
      readonly action: typeof PlainRoundAction.Refuse;
      readonly delta?: never;
      readonly kind: typeof PreflightPlanKind.Refuse;
      readonly refusal: PreflightRefusal;
      readonly round?: never;
    };

/**
 * Defines the state of a pull request and its ledger that a review preflight planned from.
 */
export interface PreflightState {
  readonly delta: PreflightDelta;
  readonly headSha: Sha;
  readonly isReady: boolean;
  readonly pendingItems: readonly PendingItem[];
  readonly reviewState: ReviewStateInput;
  readonly unansweredIds: readonly string[];
}

/**
 * Defines what a review preflight reports on a pull request.
 *
 * Its findings are those the preflight's reconciliation of the ledger produced, and are empty where
 * the pull request's diff is empty.
 */
export interface PreflightReport extends Pick<LedgerReconciliation, 'findings'> {
  readonly plan: PreflightPlan;
  /**
   * The path the ledger's corrupt file was moved to, from which a person can recover it, or null
   * where the ledger names no quarantine.
   */
  readonly quarantinedPath: null | string;
  /**
   * The state the preflight planned from, or null where the pull request's diff is empty.
   */
  readonly state: null | PreflightState;
}

/**
 * Defines the feedback on a pull request that a review preflight reads from GitHub, without the
 * comment ids its ledger claims, which the preflight passes itself, and without the ledger's
 * availability.
 */
export type PreflightFeedback = Omit<
  PullRequestFeedbackInput,
  'claimedCommentIds' | 'ledgerAvailability'
>;

/**
 * Defines what a review preflight has read from GitHub and git by the time it reports.
 */
export interface PreflightReportOptions {
  readonly feedback: PreflightFeedback;
  /**
   * The path the ledger's corrupt file was moved to, which the report carries, or null where the
   * ledger names no quarantine.
   */
  readonly quarantinedPath: null | string;
  readonly request: PreflightRequest;
  readonly reviewed: ReviewedPatchIds;
}

/**
 * Defines every failure a review preflight can return.
 */
export type PreflightError =
  | LedgerBusy
  | LedgerConflict
  | LedgerLockNotHeld
  | LedgerReadOnly
  | LedgerUnreadable
  | PatchIdReadError
  | PreflightReadError;
