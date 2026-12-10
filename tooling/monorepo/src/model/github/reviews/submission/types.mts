import type {
  SubmissionOutcome,
  SubmissionRead,
  SubmissionRefusal,
  SubmissionStepKind,
} from './constants.mts';
import type { SubmissionReadError, UnreconciledReviewError } from './errors.mts';
import type { ReviewStateReading } from './review-state-reading.mts';
import type { RoundContents } from './round-contents.mts';
import type { SubmissionContext } from './submission-context.mts';
import type {
  CommandFailure,
  IReviewGitHubClient,
  ReviewStateOptions,
} from '../../client/index.mts';
import type { DiffLines } from '../../unified-diff.mts';
import type { DuplicatePostFinding } from '../duplicates/index.mts';
import type { FeedbackItemRecord, IUnansweredItems, ReviewLead } from '../feedback/index.mts';
import type {
  Hash,
  IllegalTransition,
  ItemKey,
  LedgerBusy,
  LedgerConflict,
  LedgerKey,
  LedgerLockNotHeld,
  LedgerReadOnly,
  LedgerReconciliation,
  LedgerUnreadable,
  PostMode,
  PullRequestState,
  ReviewEvent,
  ReviewLedger,
  ReviewLedgerDependencies,
  Round,
  RoundId,
  Sha,
  WithholdReason,
} from '../ledger/index.mts';
import type {
  IPatchIdsGit,
  PatchIdReadError,
  PatchIds,
  StoredRoundDiff,
} from '../patch-id-delta/index.mts';
import type {
  IPostingGitHub,
  PendingReviewDeletionError,
  PostedReviewWrite,
  ReviewPostingError,
  ReviewPostingItem,
  ReviewPostingRoute,
} from '../posting/index.mts';
import type {
  IReAnchoringGit,
  ReAnchoringDiffError,
  ReAnchorScore,
} from '../re-anchoring/index.mts';
import type { IOpenEarlierFindings } from '../re-review/index.mts';
import type { FindingsTier, ReasonedRoundAction } from '../review-state/index.mts';
import type { ReviewStateInput, RoundPlan } from '../types.mts';

/**
 * Defines the git operations a {@link ReviewSubmission} reads a pull request's diff through.
 */
export type ISubmissionGit = IPatchIdsGit & IReAnchoringGit<CommandFailure>;

/**
 * Defines the GitHub reads and writes a {@link ReviewSubmission} makes.
 */
export type ISubmissionGitHub = IPostingGitHub &
  Pick<IReviewGitHubClient, 'getPullRequestFeedback' | 'getReviewState'>;

/**
 * Defines what a {@link ReviewSubmission} is built over.
 */
export interface ReviewSubmissionDependencies {
  readonly cwd: string;
  readonly git: ISubmissionGit;
  readonly github: ISubmissionGitHub;
  readonly ledger: ReviewLedgerDependencies;
}

/**
 * Defines the pull request a submission reviews, the feedback it submits and how it posts it.
 */
export interface SubmissionRequest {
  /**
   * The developer's confirmation that an earlier post, of unknown outcome or a pending review
   * recorded as posted, is not on GitHub.
   */
  readonly confirmedAbsent: boolean;
  /**
   * The event the developer confirmed in answer to an ask, such as approving anyway, which the
   * round is submitted with over the event its plan derives, or null where none was confirmed.
   */
  readonly confirmedEvent: null | ReviewEvent;
  readonly event: null | ReviewEvent;
  readonly force: boolean;
  readonly items: readonly FeedbackItemRecord[];
  /**
   * The lead section the review opens with, or undefined where the review has none.
   */
  readonly lead?: ReviewLead;
  readonly mode: Round['mode'];
  readonly owner: string;
  /**
   * The post mode, or null to take the default the pull request's state sets.
   */
  readonly post: null | PostMode;
  readonly pullRequest: number;
  readonly repo: string;
  readonly selection: Round['selection'];
}

/**
 * Defines the fields every submission report carries, with the findings of the run's ledger
 * reconciliations, those from before the round's plan first and then those from after a post.
 */
export interface SubmissionReportFields extends Pick<LedgerReconciliation, 'findings'> {
  /**
   * The duplicates the run repaired in the review it posted, and those it could only report.
   */
  readonly duplicates: DuplicatesReport;
  readonly event: null | ReviewEvent;
  /**
   * The keys of the pending items dropped before the post because they repeated another pending
   * item.
   */
  readonly foldedDuplicates: readonly ItemKey[];
  /**
   * The message of the failed read that placed the posted items, or null where that read succeeded
   * or did not run.
   *
   * JSON carries an `Error` as an empty object, so the report holds the message in its place.
   */
  readonly locationReadFailure: null | string;
  /**
   * The number of the reviewer's fix and blocking findings from earlier rounds whose threads are
   * still unresolved.
   */
  readonly openEarlierFindings: number;
  readonly plan: null | RoundPlan['action'];
  readonly postedItems: readonly ItemKey[];
  readonly quarantinedPath: null | string;
  readonly reviewId: null | number;
  readonly round: null | RoundId;
  readonly unanswered: readonly string[];
  /**
   * The keys of the stored items that have an anchor no line of the pull request's diff holds at
   * its head, so a post carries each of them in the review body or leaves it pending, and never as
   * a new line comment.
   */
  readonly unplacedItems: readonly ItemKey[];
  readonly withheldItems: readonly ItemKey[];
}

/**
 * Defines what a submission reports once it ends, with the reason its outcome carries.
 */
export type SubmissionReport = SubmissionReportFields &
  (
    | {
        /**
         * The keys of the items re-anchored to the pull request's head, by how their anchors
         * scored.
         */
        readonly anchors: ReAnchoredItems;
        readonly outcome: typeof SubmissionOutcome.Rebased;
        readonly reason: null;
      }
    | {
        readonly anchors?: never;
        readonly outcome: Exclude<
          SubmissionOutcome,
          | typeof SubmissionOutcome.LedgerOnly
          | typeof SubmissionOutcome.Rebased
          | typeof SubmissionOutcome.Refused
          | typeof SubmissionOutcome.Withheld
        >;
        readonly reason: null;
      }
    | {
        readonly anchors?: never;
        readonly outcome: typeof SubmissionOutcome.LedgerOnly;
        readonly reason: null | WithholdReason;
      }
    | {
        readonly anchors?: never;
        readonly outcome: typeof SubmissionOutcome.Refused;
        readonly reason: SubmissionRefusal;
      }
    | {
        readonly anchors?: never;
        readonly outcome: typeof SubmissionOutcome.Withheld;
        readonly reason: WithholdReason;
      }
  );

/**
 * Defines the keys of a round's re-anchored items, grouped by how each one's anchor scored.
 */
export type ReAnchoredItems = Readonly<Record<ReAnchorScore, readonly string[]>>;

/**
 * Defines the ledger a submission re-anchored, with the keys of the re-anchored items by how each
 * one's anchor scored.
 */
export interface ReAnchoredLedger extends Pick<LedgerReconciliation, 'findings'> {
  readonly anchors: ReAnchoredItems;
  readonly ledger: ReviewLedger;
}

/**
 * Defines the failures a submission returns in place of its report.
 */
export type SubmissionError =
  | IllegalTransition
  | LedgerBusy
  | LedgerConflict
  | LedgerLockNotHeld
  | LedgerReadOnly
  | LedgerUnreadable
  | PatchIdReadError
  | PendingReviewDeletionError
  | ReAnchoringDiffError
  | ReviewPostingError
  | SubmissionReadError
  | UnreconciledReviewError;

/**
 * Defines the step of reading a pull request's review state that can fail.
 */
export type ReviewStateReadStep = typeof SubmissionRead.ReviewState;

/**
 * Defines a failed step of reading a pull request's review state, with what caused it.
 */
export interface ReviewStateReadFailure {
  readonly cause: unknown;
  readonly read: ReviewStateReadStep;
}

/**
 * Defines the pull request whose review state is read, and the error a failed read returns.
 */
export interface ReviewStateReadOptions<Failure extends Error> extends ReviewStateOptions {
  /**
   * The mapper from a failed step of the read to the error the read returns.
   */
  readonly failureOf: (failure: ReviewStateReadFailure) => Failure;
}

/**
 * Defines what the ledger records that marks a viewer's pending review on GitHub as this tool's.
 */
export interface PendingReviewClaims {
  readonly claimedCommentIds: ReadonlySet<number>;
  /**
   * The ids of the GitHub reviews the ledger records writing, the pending reviews it created
   * included.
   */
  readonly recordedReviewIds: ReadonlySet<number>;
}

/**
 * Defines the facts about a round that a review-state reading needs from outside GitHub's read.
 */
export interface ReviewStateFacts extends PendingReviewClaims {
  readonly findings: FindingsTier;
  readonly headMoved: boolean;
  readonly isForced: boolean;
  readonly isReady: boolean;
  /**
   * The number of the reviewer's fix and blocking findings from earlier rounds whose threads are
   * still unresolved.
   */
  readonly openEarlierFindings: number;
}

/**
 * Defines the pull request states a review can still be submitted on.
 */
export type ReviewablePullRequestState =
  | typeof PullRequestState.Draft
  | typeof PullRequestState.Open;

/**
 * Defines the pull request states that conclude a pull request's review.
 */
export type ConcludedPullRequestState =
  | typeof PullRequestState.Closed
  | typeof PullRequestState.Merged;

/**
 * Defines the clients a read of a pull request's review state and patch ids takes.
 */
export type ReviewedPatchIdsDependencies = Pick<ReviewSubmissionDependencies, 'git' | 'github'>;

/**
 * Defines a pull request's review state and the patch ids of its diff, read together.
 */
export interface ReviewedPatchIds {
  /**
   * The patch id of the pull request's whole diff.
   */
  readonly patchId: Hash;
  readonly patchIds: PatchIds;
  readonly reading: ReviewStateReading;
}

/**
 * Defines what a {@link SubmissionContext} is built over: what a submission reads before it plans
 * its round.
 */
export interface SubmissionContextData extends ReviewedPatchIds {
  /**
   * The lines of the pull request's diff that an inline comment can be anchored to.
   *
   * GitHub rejects a whole review when any of its inline comments is outside the diff.
   */
  readonly diffLines: DiffLines;
  readonly key: LedgerKey;
  readonly request: SubmissionRequest;
}

/**
 * Defines the viewer's own pending review on GitHub, with the ledger items it holds.
 */
export interface OwnPendingReview {
  readonly items: readonly ItemKey[];
  readonly reviewId: number;
}

/**
 * Defines everything a submission posts one round from.
 */
export type PostingPlan = PublishingDecision &
  RoundPosting & {
    readonly plan: RoundPlan['action'];
    readonly round: RoundId;
  };

/**
 * Defines how a round that reaches GitHub is posted: as a pending review, or submitted with an
 * event.
 */
export type PublishingDecision =
  | { readonly event: ReviewEvent; readonly mode: typeof PostMode.Submit }
  | { readonly event?: never; readonly mode: typeof PostMode.Pending };

/**
 * Defines how a submission concludes the review of a closed or merged pull request.
 */
export interface ConclusionPlan {
  readonly pendingReview: null | OwnPendingReview;
  readonly state: ConcludedPullRequestState;
}

/**
 * Defines the round a submission started or reused, and the ledger that holds it.
 */
export interface StartedRound {
  readonly ledger: ReviewLedger;
  readonly round: RoundId;
}

/**
 * Defines a round a submission added items to, with the keys of the items it added and of every
 * item it offered.
 */
export interface AddedItems extends StartedRound {
  /**
   * The keys of the items this run added, leaving out the ones the round already held.
   */
  readonly keys: readonly ItemKey[];
  /**
   * The key of every offered item, whether the round already held it or this run added it.
   */
  readonly offeredKeys: readonly ItemKey[];
}

/**
 * Defines the ledger after a submission recorded its round's unanswered questions, with the report
 * line of each.
 */
export interface AnsweredLedger {
  readonly ledger: ReviewLedger;
  readonly unanswered: readonly string[];
}

/**
 * Defines the round a submission adds its items to, by the plan and post mode that start it.
 */
export interface RoundAddition {
  readonly context: SubmissionContext;
  readonly plan: RoundPlan['action'];
  readonly post: PostMode;
}

/**
 * Defines what a submission plans its step from.
 */
export interface PlannedStepOptions {
  readonly context: SubmissionContext;
  readonly headMoved: boolean;
}

/**
 * Defines the submission a step is planned for, and how the pull request's diff stands against the
 * latest stored round.
 */
export interface DiffStepOptions {
  readonly context: SubmissionContext;
  readonly diff: StoredRoundDiff;
}

/**
 * Defines the review-state input of an open or draft pull request.
 */
export type ReviewableStateInput = Exclude<
  ReviewStateInput,
  { readonly pullRequest: ConcludedPullRequestState }
>;

/**
 * Defines what a submission plans a step from for an open or draft pull request.
 */
export interface ReviewableStepOptions {
  readonly context: SubmissionContext;
  readonly input: ReviewableStateInput;
}

/**
 * Defines what a submission plans a step from for a round plan that can post.
 */
export interface PostingStepOptions extends ReviewableStepOptions {
  readonly plan: Exclude<RoundPlan, { readonly action: ReasonedRoundAction }>;
}

/**
 * Defines what {@link SubmissionContext.postingDecisionOf} decides a round's post mode and review
 * event from.
 */
export interface PostingDecisionOptions extends Pick<PostingStepOptions, 'input' | 'plan'> {
  readonly contents: RoundContents;
}

/**
 * Defines what a review submitted on another author's pull request is decided from.
 */
export type PeerSubmissionDecisionOptions = Pick<PostingDecisionOptions, 'contents' | 'plan'>;

/**
 * Defines the post mode a round is posted with, carrying the review event where it submits, or the
 * refusal that stops it.
 */
export type PostingDecision =
  | (PublishingDecision & { readonly refusal?: never })
  | { readonly event?: never; readonly mode: typeof PostMode.None; readonly refusal?: never }
  | { readonly event?: never; readonly mode?: never; readonly refusal: SubmissionRefusal };

/**
 * Defines what a submission plans a step from for a round plan that holds its items back.
 */
export interface HeldStepOptions {
  readonly context: SubmissionContext;
  readonly plan: Extract<RoundPlan, { readonly action: ReasonedRoundAction }>;
}

/**
 * Defines a posting plan that submits its review with an event.
 */
export type SubmitPostingPlan = Extract<PostingPlan, { readonly mode: typeof PostMode.Submit }>;

/**
 * Defines what a {@link RoundContents} is built over.
 */
export interface RoundContentsData {
  readonly diffLines: DiffLines;
  /**
   * The pull request's head, which each new item's anchor is taken at.
   */
  readonly headSha: Sha;
  readonly items: readonly FeedbackItemRecord[];
  readonly lead?: ReviewLead;
  readonly ledger: ReviewLedger;
  readonly openEarlierFindings: IOpenEarlierFindings;
}

/**
 * Defines the review a round posts: its body, its items and the viewer's pending review it meets.
 */
export interface RoundPosting {
  readonly body: string;
  readonly existingReview: null | OwnPendingReview;
  readonly isOnExistingReview: boolean;
  readonly items: readonly ReviewPostingItem[];
  /**
   * The items with no live anchor that are posting in a review the ledger records as posted,
   * which the review's body carries again.
   */
  readonly parkedItems: readonly ItemKey[];
  /**
   * The round's items the ledger records on a pending review on GitHub by a comment the viewer's
   * pending review no longer holds, which go back to drafted with that review's items when the
   * round replaces it.
   */
  readonly strandedItems: readonly ItemKey[];
}

/**
 * Defines the round a review was posted from and the write that posted it, from which a submission
 * records a review submitted with none of the round's items.
 */
export interface ItemlessSubmissionOptions {
  readonly round: RoundId;
  readonly written: PostedReviewWrite;
}

/**
 * Defines the round whose review {@link RoundContents.postingOf} builds, and the items new to it.
 */
export interface RoundPostingOptions {
  readonly newKeys: ReadonlySet<ItemKey>;
  /**
   * The key of every item offered to the round, or undefined where the caller offered none.
   */
  readonly offeredKeys?: readonly ItemKey[];
  readonly reading: ReviewStateReading;
  readonly round: RoundId;
}

/**
 * Defines what a {@link ReviewPublication} is built over.
 */
export interface ReviewPublicationData {
  readonly headSha: Sha;
  readonly request: SubmissionRequest;
  readonly route: ReviewPostingRoute;
}

/**
 * Defines the round whose unanswered questions a submission records.
 */
export interface RoundAnswering {
  readonly round: RoundId;
  readonly unanswered: IUnansweredItems;
}

/**
 * Defines the refused move or failed save that stops a submission's ledger change.
 */
export type SavedLedgerError =
  | IllegalTransition
  | LedgerConflict
  | LedgerLockNotHeld
  | LedgerReadOnly
  | LedgerUnreadable;

/**
 * Defines the round, and the submission it belongs to, whose unanswered questions are recorded.
 */
export interface AnsweredLedgerOptions {
  readonly context: SubmissionContext;
  readonly round: RoundId;
}

/**
 * Defines what a submission builds its posting plan from.
 */
export interface PostingPlanOptions extends AnsweredLedger {
  readonly added: AddedItems;
  readonly context: SubmissionContext;
  readonly decision: PublishingDecision;
  /**
   * The keys of the pending items dropped before the post because they repeated another pending
   * item.
   */
  readonly foldedDuplicates: readonly ItemKey[];
  readonly plan: RoundPlan['action'];
}

/**
 * Defines what the repair of a posted review's duplicates reports: what it repaired and what it
 * could only report.
 *
 * Both lists hold messages rather than errors, because JSON carries an `Error` as an empty object.
 */
export interface DuplicatesReport {
  readonly repaired: readonly string[];
  readonly reported: readonly string[];
}

/**
 * Defines the posted review whose state is read again, with the duplicates repaired before that
 * read, where there are any.
 */
export interface RereadAfterPostOptions {
  readonly duplicates?: DuplicatesReport;
  readonly reviewId: number;
}

/**
 * Defines the round a fold of repeated pending items leaves, with the keys of the items it dropped.
 */
export interface FoldedRound {
  readonly added: AddedItems;
  readonly foldedDuplicates: readonly ItemKey[];
}

/**
 * Defines the posted review whose duplicates are repaired, with the review state read after the
 * post and the request that posted it.
 */
export interface PostedDuplicatesOptions {
  readonly reading: ReviewStateReading;
  readonly request: SubmissionRequest;
  readonly reviewId: number;
}

/**
 * Defines the duplicate findings that concern a posted review: the ones a repair acts on, and the
 * messages for the ones that only touch the review.
 */
export interface ScopedFindings {
  readonly findings: readonly DuplicatePostFinding[];
  readonly touching: readonly string[];
}

/**
 * Defines the step a submission plans for its round: to conclude, to post or only to report.
 */
export type SubmissionStep =
  | {
      readonly conclusion: ConclusionPlan;
      readonly foldedDuplicates?: never;
      readonly kind: typeof SubmissionStepKind.Conclude;
      readonly posting?: never;
      readonly report?: never;
      readonly unanswered?: never;
    }
  | {
      readonly conclusion?: never;
      /**
       * The keys of the pending items dropped before the post because they repeated another
       * pending item.
       */
      readonly foldedDuplicates: readonly ItemKey[];
      readonly kind: typeof SubmissionStepKind.Post;
      readonly posting: PostingPlan;
      readonly report?: never;
      /**
       * The ids of the pull request's feedback still waiting for a reply, which the report names.
       */
      readonly unanswered: readonly string[];
    }
  | {
      readonly conclusion?: never;
      readonly foldedDuplicates?: never;
      readonly kind: typeof SubmissionStepKind.Report;
      readonly posting?: never;
      readonly report: SubmissionReport;
      readonly unanswered?: never;
    };

/**
 * Defines the step that posts a round, with the feedback still waiting for a reply.
 */
export type PostSubmissionStep = Extract<
  SubmissionStep,
  { readonly kind: typeof SubmissionStepKind.Post }
>;

/**
 * Defines the step a submission plans while it holds the ledger's lock, with the quarantine the
 * ledger names and the reviewer's earlier findings still open.
 */
export interface LockedSubmissionStep extends Pick<LedgerReconciliation, 'findings'> {
  /**
   * The number of the reviewer's fix and blocking findings from earlier rounds whose threads are
   * still unresolved.
   */
  readonly openEarlierFindings: number;
  /**
   * The path the ledger's corrupt file was moved to, from which a person can recover it, or null
   * where the ledger names no quarantine.
   */
  readonly quarantinedPath: null | string;
  readonly step: SubmissionStep;
  readonly unplacedItems: readonly ItemKey[];
}

/**
 * Defines the step a submission plans, with the stored items it found it cannot place and the
 * reviewer's earlier findings still open.
 */
export type PlannedSubmissionStep = Pick<
  LockedSubmissionStep,
  'findings' | 'openEarlierFindings' | 'step' | 'unplacedItems'
>;
