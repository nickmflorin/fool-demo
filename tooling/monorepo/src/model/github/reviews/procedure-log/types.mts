import type { CaptureStopAction, ReviewStopAction } from './constants.mts';
import type { PartStatus } from '../../../../config/pull-requests/composition.mts';
import type {
  PlainReviewProcedureEvent,
  RequiredReviewStep,
  ReviewClaimSkipReason,
  ReviewProcedureEvent,
  ReviewProcedureRecord,
  ReviewReference,
} from '../../../../config/pull-requests/review-procedure-events.mts';
import type { ISessionTranscript, TranscriptWrite } from '../../../claude/index.mts';
import type { TranscriptStampedToolUse } from '../../../claude/transcript-types.mts';
import type { StoppedReviewCause } from '../stopped-review/constants.mts';

/**
 * Defines one record of the review procedure log as its line stores it.
 */
export interface LoggedProcedureRecord extends ReviewProcedureRecord {
  /**
   * The skill a capture opened for, the status of a composed review's defects part, the reason a
   * review claim was skipped or the time a review started, or null where the event carries none of
   * them.
   */
  readonly detail: null | string;
  /**
   * The id of the prompt the record was made under, or null where none is known.
   *
   * Claude Code puts the id on a hook payload as `prompt_id` and on a transcript's user record as
   * `promptId`, which is how a prompt the developer typed after the record is found.
   */
  readonly promptId: null | string;
}

/**
 * Defines a capture the review procedure log has open, by the pull request and the skill it names.
 */
export interface OpenCapture {
  readonly pullRequest: null | number;
  readonly skill: null | string;
}

/**
 * Defines the pull request and the skill a capture is opened for, and the prompt it opens under.
 */
export interface RecordCaptureOpenOptions {
  /**
   * The id of the prompt the capture opens under, or null where none is known.
   */
  readonly promptId: null | string;
  readonly pullRequest: null | number;
  readonly skill: string;
}

/**
 * Defines the pull request a review was composed for, and the status of its defects part.
 */
export interface RecordComposedOptions {
  readonly defects: PartStatus;
  readonly pullRequest: null | number;
}

/**
 * Defines a skipped review claim, as the review procedure log records it.
 */
export interface RecordClaimSkippedOptions {
  readonly pullRequest: number;
  readonly reason: ReviewClaimSkipReason;
  /**
   * The time recorded as the review's start where the skip opens the review.
   */
  readonly startedAt: string;
}

/**
 * Defines a conversation comment `pr-feedback` posted, as the review procedure log receives it.
 */
export interface RecordPostedCommentOptions {
  readonly body: string;
  readonly pullRequest: number;
  /**
   * The time recorded as the review's start where the claim comment opens the review.
   */
  readonly startedAt: string;
}

/**
 * Defines the launch of a reader agent, `pr-reviewer` or `pr-rule-reviewer`, as the review
 * procedure log records it.
 */
export interface RecordReaderLaunchOptions {
  /**
   * The pull request the reader was launched for, or null where the launch names none.
   */
  readonly pullRequest: null | number;
  /**
   * The time recorded as the review's start where the launch opens the review.
   */
  readonly startedAt: string;
}

/**
 * Defines the pull request whose reviewers the coverage check passed for.
 */
export interface RecordCorpusCoveredOptions {
  readonly pullRequest: number;
}

/**
 * Defines a pull request's review that stopped before it finished, and the cause of the stop.
 */
export interface RecordStoppedOptions {
  readonly cause: StoppedReviewCause;
  readonly pullRequest: number;
}

/**
 * Defines the resumption of a pull request's stopped review, as the review procedure log records
 * it.
 */
export interface RecordResumedOptions {
  /**
   * Whether the resumed review carries over the defects part of the stopped review.
   */
  readonly hasDefects: boolean;
  /**
   * Whether the resumed review carries over the lead reviewer's report of the stopped review.
   */
  readonly hasLeadReport: boolean;
  readonly pullRequest: number;
  /**
   * The ids of the sessions the stopped review's readers ran in, each recorded once however often
   * it repeats.
   */
  readonly sessionIds: readonly string[];
  /**
   * The time recorded as the review's start where the resumption opens the review.
   */
  readonly startedAt: string;
}

/**
 * Defines what a stop does to the review in progress, with what the review still owes where it is
 * held.
 */
export type ReviewStopVerdict =
  | {
      readonly action: typeof ReviewStopAction.Close | typeof ReviewStopAction.None;
      readonly missing?: never;
      readonly stopNoticeOwedFor?: never;
      readonly unread?: never;
    }
  | {
      readonly action: typeof ReviewStopAction.Hold;
      readonly missing: readonly RequiredReviewStep[];
      /**
       * The pull requests whose review stopped and whose notice of the stop is not yet recorded.
       */
      readonly stopNoticeOwedFor: readonly number[];
      readonly unread: readonly ReviewReference[];
    };

/**
 * Defines the parts of a session's transcript that show which conditional references a review was
 * due to read and which it read in full.
 */
export interface IReviewTranscript {
  hasCallFailed(toolUseId: string): boolean;
  readonly stampedToolUses: readonly TranscriptStampedToolUse[];
  wasCallDenied(toolUseId: string): boolean;
  readonly wholeFileReads: readonly string[];
  readonly writes: readonly TranscriptWrite[];
}

/**
 * Defines the records of a review and the session transcript its reference reads are judged from.
 */
export interface ReviewReferenceReadsOptions {
  readonly review: readonly LoggedProcedureRecord[];
  readonly transcript: IReviewTranscript;
}

/**
 * Defines the time a review started, as the review procedure log records it.
 */
export interface RecordStartOptions {
  readonly startedAt: string;
}

/**
 * Defines what a stop does to the capture the log has open, with the capture where it is held.
 */
export type CaptureStopVerdict =
  | {
      readonly action: typeof CaptureStopAction.Discard | typeof CaptureStopAction.None;
      readonly capture?: never;
    }
  | {
      readonly action: typeof CaptureStopAction.Hold;
      readonly capture: OpenCapture;
    };

/**
 * Defines what a stop does to the review and to the capture in progress.
 */
export interface StopVerdict {
  readonly capture: CaptureStopVerdict;
  readonly review: ReviewStopVerdict;
}

/**
 * Defines where one session's review procedure log is kept.
 */
export interface ReviewProcedureLogOptions {
  readonly directory: string;
  readonly sessionId: string;
}

/**
 * Defines the reviewer agent an outcome comes from, and the pull request it was launched for.
 */
export interface ReviewerOutcome {
  readonly agentId: string;
  /**
   * The pull request the reviewer was launched for, or null where that is unknown, so that one
   * reviewer's outcome is never counted against another pull request's reviewers.
   */
  readonly pullRequest: null | number;
}

/**
 * Defines one session's log of its `pr-reviewing` review procedure and of the captures review
 * skills open.
 */
export interface IReviewProcedureLog {
  hasReachedReviewSteps(): boolean;
  /**
   * Reads the open capture that still holds review posts, or null where none does.
   *
   * By product decision a capture holds posts until the developer types a new prompt, and no other
   * prompt ends the hold.
   */
  holdingCapture(transcript: ISessionTranscript): null | OpenCapture;
  /**
   * Returns whether the log has a capture open that names the pull request, warning and answering
   * `false` where the log cannot be read.
   */
  isCaptureOpenFor(pullRequest: number): boolean;
  isReviewInProgress(): boolean;
  latestReviewEvents(): ReviewProcedureEvent[];
  latestReviewRecords(): ReviewProcedureRecord[];
  /**
   * Reads the capture the log has open, or null where none is open.
   */
  openCapture(): null | OpenCapture;
  /**
   * The ids of the sessions the review's readers ran in: this session, and each session a
   * resumption in the review names.
   */
  readonly readerSessionIds: readonly string[];
  record(event: PlainReviewProcedureEvent): void;
  /**
   * Records that a capture opened for a skill on a pull request.
   */
  recordCaptureOpen(options: RecordCaptureOpenOptions): void;
  /**
   * Records that a pull request's review claim was skipped, with the reason, first recording the
   * review's start where no review is in progress.
   */
  recordClaimSkipped(options: RecordClaimSkippedOptions): void;
  /**
   * Records that the review was composed, with the status of its defects part.
   */
  recordComposed(options: RecordComposedOptions): void;
  /**
   * Records that the coverage check passed for the rules a pull request's reviewers were handed.
   */
  recordCorpusCovered(options: RecordCorpusCoveredOptions): void;
  /**
   * Records a pull request's review claim where a posted conversation comment's body, trimmed, is
   * `ReviewClaimCommentBody`, first recording the review's start where no review is in progress,
   * and records nothing for any other comment.
   */
  recordPostedComment(options: RecordPostedCommentOptions): void;
  /**
   * Records that a pull request's stopped review resumed, first recording the review's start where
   * no review is in progress, and records the lead reviewer's report and the defects part it
   * carries over.
   */
  recordResumed(options: RecordResumedOptions): void;
  /**
   * Records that a reviewer agent ended without a report, once per agent.
   *
   * A reviewer that ends on a Claude Code harness error records nothing else, so with no failure
   * recorded, a reviewer that ended that way would look as if it were still running.
   */
  recordReviewerFailure(outcome: ReviewerOutcome): void;
  /**
   * Records the launch of a `pr-reviewer` agent, first recording the review's start where no
   * review is in progress.
   */
  recordReviewerLaunch(options: RecordReaderLaunchOptions): void;
  /**
   * Records that a reviewer agent reported, once per agent.
   */
  recordReviewerReport(outcome: ReviewerOutcome): void;
  /**
   * Records the launch of a reviewer that reads one slice of a sliced rule corpus, first recording
   * the review's start where no review is in progress.
   */
  recordRuleReviewerLaunch(options: RecordReaderLaunchOptions): void;
  /**
   * Records the start of a review with the time it started, replacing every earlier record but the
   * latest capture-open record.
   */
  recordStart(options: RecordStartOptions): void;
  /**
   * Records the events a stop verdict calls for, each at most once.
   */
  recordStop(verdict: StopVerdict): void;
  /**
   * Records that a pull request's review stopped before it finished, with the cause of the stop.
   */
  recordStopped(options: RecordStoppedOptions): void;
  reviewEvents(): ReviewProcedureEvent[];
  /**
   * Decides what a stop does to the review and to the capture in progress, recording nothing.
   *
   * Given a transcript, the review is also held on each conditional reference whose condition held
   * since the review started and that the session never read in full. Given null, no reference
   * holds it.
   *
   * A pull request whose review stopped holds the review until the notice of the stop is recorded
   * for it, and its own records count toward no required step.
   */
  stopVerdict(transcript: IReviewTranscript | null): StopVerdict;
}
