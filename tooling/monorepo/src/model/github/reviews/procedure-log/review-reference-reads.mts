import { DateTime } from 'luxon';

import type {
  IReviewTranscript,
  LoggedProcedureRecord,
  ReviewReferenceReadsOptions,
} from './types.mts';

import {
  ReviewProcedureEvent,
  ReviewReference,
  ReviewReferences,
} from '../../../../config/pull-requests/review-procedure-events.mts';
import { Lazy } from '../../../base/lazy.mts';
import { WorktreeToolName } from '../../../claude/constants.mts';

import { ReviewNotesFilePattern, SubagentLaunchToolName } from './constants.mts';

const WorktreeToolNames: ReadonlySet<string> = new Set(Object.values(WorktreeToolName));

const SubagentLaunchToolNames: ReadonlySet<string> = new Set(Object.values(SubagentLaunchToolName));

/**
 * Resolves which conditional references of the `pr-reviewing` skill a review left unread: those
 * whose condition held since the review started and that the session never read in full.
 */
export class ReviewReferenceReads {
  readonly #transcript: IReviewTranscript;
  readonly #toolUsesSinceStart = new Lazy(() =>
    this.#transcript.stampedToolUses.filter(use => this.#isSinceStart(use.latestTimestamp)),
  );
  readonly #hasFailedLaunch = new Lazy((): boolean =>
    this.#toolUsesSinceStart.value.some(
      use => SubagentLaunchToolNames.has(use.name) && this.#transcript.hasCallFailed(use.id),
    ),
  );
  readonly #hasMovedCheckout = new Lazy((): boolean =>
    this.#toolUsesSinceStart.value.some(
      use =>
        WorktreeToolNames.has(use.name) &&
        !this.#transcript.wasCallDenied(use.id) &&
        !this.#transcript.hasCallFailed(use.id),
    ),
  );
  readonly #hasWrittenNotes = new Lazy((): boolean =>
    this.#transcript.writes.some(
      write =>
        !write.isDenied &&
        this.#isSinceStart(write.timestamp) &&
        ReviewNotesFilePattern.test(write.path),
    ),
  );
  readonly #review: readonly LoggedProcedureRecord[];
  readonly #recorded = new Lazy(
    (): ReadonlySet<ReviewProcedureEvent> => new Set(this.#review.map(record => record.event)),
  );
  readonly #startedAt = new Lazy((): DateTime | null =>
    ReviewReferenceReads.#instantOf(
      this.#review.find(record => record.event === ReviewProcedureEvent.Started)?.detail ?? null,
    ),
  );

  private constructor({ review, transcript }: ReviewReferenceReadsOptions) {
    this.#review = review;
    this.#transcript = transcript;
  }

  public get unread(): readonly ReviewReference[] {
    return Object.values(ReviewReference).filter(
      reference => this.#isDue(reference) && !this.#isRead(reference),
    );
  }

  static #instantOf(timestamp: null | string): DateTime | null {
    if (timestamp === null) {
      return null;
    }
    const instant = DateTime.fromISO(timestamp, { setZone: true });
    return instant.isValid ? instant : null;
  }

  #isDue(reference: ReviewReference): boolean {
    switch (reference) {
      case ReviewReference.Ceilings:
        return (
          this.#recorded.value.has(ReviewProcedureEvent.CeilingReached) ||
          this.#hasFailedLaunch.value
        );
      case ReviewReference.CheckoutChoice:
        return (
          this.#recorded.value.has(ReviewProcedureEvent.CheckoutElsewhere) ||
          this.#hasMovedCheckout.value
        );
      case ReviewReference.EarlierComments:
        return (
          this.#recorded.value.has(ReviewProcedureEvent.PendingReview) ||
          this.#hasWrittenNotes.value
        );
      case ReviewReference.ReReviewRound:
        return (
          this.#recorded.value.has(ReviewProcedureEvent.EarlierRound) ||
          this.#recorded.value.has(ReviewProcedureEvent.PendingReview) ||
          this.#hasWrittenNotes.value
        );
    }
  }

  #isRead(reference: ReviewReference): boolean {
    return this.#transcript.wholeFileReads.some(read =>
      read.endsWith(`/${ReviewReferences[reference].path}`),
    );
  }

  #isSinceStart(timestamp: null | string): boolean {
    const startedAt = this.#startedAt.value;
    if (startedAt === null) {
      return true;
    }
    const instant = ReviewReferenceReads.#instantOf(timestamp);
    return instant !== null && instant >= startedAt;
  }

  public static of(options: ReviewReferenceReadsOptions): ReviewReferenceReads {
    return new ReviewReferenceReads(options);
  }
}
