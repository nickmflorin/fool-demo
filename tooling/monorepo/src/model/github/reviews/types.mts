import type { PullRequestState, ReviewEvent, WithholdReason } from './ledger/index.mts';
import type { OpenCapture } from './procedure-log/index.mts';
import type {
  EventRoundAction,
  FindingsTier,
  PlainRoundAction,
  ReasonedRoundAction,
  ViewerPending,
  ViewerVerdict,
} from './review-state/index.mts';
import type { WriteTargetSchema } from './schemas.mts';
import type { CompositionPart, PartStatus } from '../../../config/pull-requests/composition.mts';
import type { WriteState } from '../../../config/pull-requests/ledger.mts';
import type {
  ReviewWriteClass,
  ReviewWriteGap,
} from '../../../config/pull-requests/review-write-classes.mts';
import type {
  FormatOnlyClass,
  FormatOnlySubcommand,
  ReviewWriteHold,
} from '../../../config/pull-requests/review-write-denials.mts';
import type { z } from 'zod';

/**
 * Defines what a one-off write to a pull request is read from.
 */
export interface OneOffWriteInputs {
  readonly body: string;
  readonly writeClass: FormatOnlyClass;
}

/**
 * Defines what a one-off write to a pull request settles about the body it posts.
 */
export interface IOneOffWrite {
  readonly isCommand: boolean;
  /**
   * The body as it is posted, carrying the agent's marker unless it is a command comment.
   */
  readonly postedBody: string;
}

export type WriteTarget = Readonly<z.infer<typeof WriteTargetSchema>>;

/**
 * Defines one write on a pull request, as its payload is identified.
 */
export interface WritePayloadInputs {
  readonly body: string;
  /**
   * The event a review is submitted with, so that a body submitted as a comment and the same body
   * submitted as an approval are two payloads.
   */
  readonly event: null | string;
  /**
   * The parts of the write that its call failed to name.
   */
  readonly gaps: readonly ReviewWriteGap[];
  readonly owner: null | string;
  readonly pullRequest: null | number;
  /**
   * The global node id of the pull request, by which a GraphQL write names it.
   */
  readonly pullRequestNodeId: null | string;
  readonly repo: null | string;
  readonly target: WriteTarget;
  readonly writeClass: ReviewWriteClass;
}

/**
 * Defines the reading of one write's payload.
 */
export interface IWritePayload {
  /**
   * The identity of the write's payload, which differs for the same body sent to another target
   * where the write is identified.
   */
  readonly hash: string;
  /**
   * The verdict that the write is a comment whose body is a command rather than review prose.
   */
  readonly isCommand: boolean;
  /**
   * The verdict that the write's call named everything its identity depends on.
   */
  readonly isIdentified: boolean;
}

/**
 * Defines what the verdict on one write to a pull request is decided from.
 */
export interface ReviewWriteVerdictInputs {
  readonly holdingCapture: null | OpenCapture;
  readonly isCommand: boolean;
  readonly isRecorded: boolean;
  readonly pullRequest: null | number;
  readonly writeClass: ReviewWriteClass;
  /**
   * The state of the one-off write the ledger records under the write's payload hash, or null where
   * it records none.
   */
  readonly writeState: null | WriteState;
}

/**
 * Defines why a write to a pull request is refused, with what the refusal names.
 */
export type ReviewWriteRefusal =
  | {
      readonly capture: OpenCapture;
      readonly hold: typeof ReviewWriteHold.CapturedReview;
      readonly subcommand?: never;
    }
  | {
      readonly capture?: never;
      readonly hold:
        | typeof ReviewWriteHold.DuplicateWrite
        | typeof ReviewWriteHold.HandRunCommentDelete;
      readonly subcommand?: never;
    }
  | {
      readonly capture?: never;
      readonly hold:
        | typeof ReviewWriteHold.UnknownWriteOutcome
        | typeof ReviewWriteHold.UnrecordedFormatOnly;
      readonly subcommand: FormatOnlySubcommand;
    };

/**
 * Defines the verdict on one write to a pull request: whether it is refused and in what words,
 * and whether the call is captured.
 */
export interface IReviewWriteVerdict {
  readonly capturesCall: boolean;
  readonly refusal: null | ReviewWriteRefusal;
  readonly refusalText: null | string;
}

/**
 * Defines one denied review-class post, as its capture records it.
 */
export interface CapturedCall {
  readonly body: string;
  readonly pullRequest: null | number;
  readonly target: WriteTarget;
  readonly writeClass: ReviewWriteClass;
}

/**
 * Defines where one session's captured review posts are kept.
 */
export interface ReviewCapturesOptions {
  readonly directory: string;
  readonly sessionId: string;
}

/**
 * Defines one session's store of the review-class posts that were denied, kept so that their
 * findings are not lost.
 *
 * A refused GraphQL review names no pull request, so a capture with none is kept under a null pull
 * request rather than dropped.
 */
export interface IReviewCaptures {
  /**
   * Reads the posts captured for a pull request in the session, or those that named none where the
   * pull request is null.
   */
  read(pullRequest: null | number): readonly CapturedCall[];
  /**
   * Records a denied post under its pull request, skipping one whose identical capture is already
   * stored, so a retried call does not record the same post twice.
   *
   * The Claude Code harness runs the hooks of the calls one message issues concurrently, so a
   * capture is appended and never written by reading and rewriting the store, which would drop a
   * capture recorded in between.
   */
  record(call: CapturedCall): void;
}

/**
 * Defines the composition recorded for one review round.
 */
export interface CompositionRecord {
  readonly defectsSource: null | string;
  readonly parts: Readonly<Record<CompositionPart, PartStatus>>;
  /**
   * The count of evidence-tier questions the developer still has to answer: findings that
   * contradict the change and that refutation did not settle.
   */
  readonly unansweredQuestions: number;
}

/**
 * Defines the reading of a review round's composition that decides whether its review may post.
 */
export interface IReviewComposition {
  readonly hasUnansweredQuestion: boolean;
  /**
   * The verdict that the round's review may post.
   *
   * A review posts only once every part has returned or been turned off, at least one part has
   * returned and no question is unanswered, so a round whose parts were all turned off never counts
   * as complete. A defects source never stands in for a failed or pending rules or lenses part,
   * and a round with no composition recorded is never complete.
   */
  readonly isComplete: boolean;
  readonly record: CompositionRecord | null;
  readonly unsettledParts: readonly CompositionPart[];
}

type ReviewStateFact =
  | 'findings'
  | 'headMoved'
  | 'isForced'
  | 'isOwnPullRequest'
  | 'isReady'
  | 'openEarlierFindings'
  | 'pending'
  | 'round'
  | 'verdict';

type CarryingOnly<Carried extends ReviewStateFact> = Readonly<
  Partial<Record<Exclude<ReviewStateFact, Carried>, never>>
>;

type ConcludedPullRequestState = typeof PullRequestState.Closed | typeof PullRequestState.Merged;

type ReviewablePullRequestState = typeof PullRequestState.Draft | typeof PullRequestState.Open;

interface ConcludedInput<State extends ConcludedPullRequestState> extends CarryingOnly<never> {
  readonly pullRequest: State;
}

interface PendingReviewItemsInput<
  State extends ReviewablePullRequestState,
> extends CarryingOnly<'pending'> {
  readonly pending: typeof ViewerPending.ReviewItems;
  readonly pullRequest: State;
}

interface PendingHumanNotesInput<State extends ReviewablePullRequestState> extends CarryingOnly<
  'isOwnPullRequest' | 'pending'
> {
  readonly isOwnPullRequest: boolean;
  readonly pending: typeof ViewerPending.HumanNotes;
  readonly pullRequest: State;
}

interface DraftWithoutPendingInput extends CarryingOnly<'isForced' | 'pending' | 'verdict'> {
  readonly isForced: false;
  readonly pending: typeof ViewerPending.None;
  readonly pullRequest: typeof PullRequestState.Draft;
  readonly verdict: null | ViewerVerdict;
}

interface OpenWithoutPendingInput {
  readonly pending: typeof ViewerPending.None;
  readonly pullRequest: typeof PullRequestState.Open;
}

interface UnreviewedInput extends CarryingOnly<'pending' | 'verdict'>, OpenWithoutPendingInput {
  readonly verdict: null;
}

interface DismissedStaleInput
  extends
    CarryingOnly<'headMoved' | 'isForced' | 'isReady' | 'pending' | 'verdict'>,
    OpenWithoutPendingInput {
  readonly headMoved: boolean;
  readonly isForced: boolean;
  readonly isReady: boolean;
  readonly verdict: typeof ViewerVerdict.DismissedStale;
}

interface ApprovedHeadMovedInput
  extends
    CarryingOnly<'headMoved' | 'isForced' | 'isReady' | 'pending' | 'verdict'>,
    OpenWithoutPendingInput {
  readonly headMoved: true;
  readonly isForced: boolean;
  readonly isReady: boolean;
  readonly verdict: typeof ViewerVerdict.Approved;
}

interface ApprovedHeadUnchangedInput
  extends CarryingOnly<'findings' | 'headMoved' | 'pending' | 'verdict'>, OpenWithoutPendingInput {
  readonly findings: FindingsTier;
  readonly headMoved: false;
  readonly verdict: typeof ViewerVerdict.Approved;
}

interface ChangesRequestedReadyInput
  extends
    CarryingOnly<'findings' | 'isReady' | 'openEarlierFindings' | 'pending' | 'verdict'>,
    OpenWithoutPendingInput {
  readonly findings: FindingsTier;
  readonly isReady: true;
  /**
   * The number of the reviewer's fix and blocking findings from earlier rounds whose threads are
   * still unresolved.
   */
  readonly openEarlierFindings: number;
  readonly verdict: typeof ViewerVerdict.ChangesRequested;
}

interface ChangesRequestedHeadMovedInput
  extends
    CarryingOnly<'headMoved' | 'isForced' | 'isReady' | 'pending' | 'verdict'>,
    OpenWithoutPendingInput {
  readonly headMoved: true;
  readonly isForced: boolean;
  readonly isReady: false;
  readonly verdict: typeof ViewerVerdict.ChangesRequested;
}

interface ChangesRequestedHeadUnchangedInput
  extends
    CarryingOnly<'findings' | 'headMoved' | 'isForced' | 'isReady' | 'pending' | 'verdict'>,
    OpenWithoutPendingInput {
  readonly findings: FindingsTier;
  readonly headMoved: false;
  readonly isForced: boolean;
  readonly isReady: false;
  readonly verdict: typeof ViewerVerdict.ChangesRequested;
}

type OpenWithoutPendingVerdictInput =
  | ApprovedHeadMovedInput
  | ApprovedHeadUnchangedInput
  | ChangesRequestedHeadMovedInput
  | ChangesRequestedHeadUnchangedInput
  | ChangesRequestedReadyInput
  | DismissedStaleInput
  | UnreviewedInput;

interface ForcedDraftInput extends CarryingOnly<'isForced' | 'pending' | 'round'> {
  readonly isForced: true;
  readonly pending: typeof ViewerPending.None;
  readonly pullRequest: typeof PullRequestState.Draft;
  readonly round: OpenWithoutPendingVerdictInput;
}

/**
 * Defines the facts about a pull request and the viewer's review that decide a round's plan, each
 * variant carrying only the facts its pull request state and the viewer's review make relevant.
 * A forced draft pull request on which the viewer holds a verdict carries the input of an open
 * pull request as a nested round.
 */
export type ReviewStateInput =
  | ApprovedHeadMovedInput
  | ApprovedHeadUnchangedInput
  | ChangesRequestedHeadMovedInput
  | ChangesRequestedHeadUnchangedInput
  | ChangesRequestedReadyInput
  | ConcludedInput<typeof PullRequestState.Closed>
  | ConcludedInput<typeof PullRequestState.Merged>
  | DismissedStaleInput
  | DraftWithoutPendingInput
  | ForcedDraftInput
  | PendingHumanNotesInput<typeof PullRequestState.Draft>
  | PendingHumanNotesInput<typeof PullRequestState.Open>
  | PendingReviewItemsInput<typeof PullRequestState.Draft>
  | PendingReviewItemsInput<typeof PullRequestState.Open>
  | UnreviewedInput;

/**
 * Defines the action a review round takes, with the reason or the review event the action carries.
 */
export type RoundPlan =
  | {
      readonly action: EventRoundAction;
      readonly event: typeof ReviewEvent.RequestChanges;
      readonly reason?: never;
    }
  | {
      readonly action: Exclude<PlainRoundAction, typeof PlainRoundAction.ReApprove>;
      readonly event?: never;
      readonly reason?: never;
    }
  | {
      readonly action: ReasonedRoundAction;
      readonly event?: never;
      readonly reason: WithholdReason;
    }
  | {
      readonly action: typeof PlainRoundAction.ReApprove;
      readonly event: typeof ReviewEvent.Approve;
      readonly reason?: never;
    };
