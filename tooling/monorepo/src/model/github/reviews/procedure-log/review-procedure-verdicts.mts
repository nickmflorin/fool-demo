import type {
  CaptureStopVerdict,
  IReviewTranscript,
  LoggedProcedureRecord,
  OpenCapture,
  ReviewStopVerdict,
} from './types.mts';
import type { PartStatus } from '../../../../config/pull-requests/composition.mts';
import type {
  RequiredReviewStep,
  ReviewReference,
} from '../../../../config/pull-requests/review-procedure-events.mts';
import type { ISessionTranscript } from '../../../claude/index.mts';

import { PartStatuses } from '../../../../config/pull-requests/composition.mts';
import {
  RequiredReviewSteps,
  ReviewProcedureEvent,
  ReviewProcedureEventRoles,
} from '../../../../config/pull-requests/review-procedure-events.mts';

import { CaptureStopAction, ReviewStopAction } from './constants.mts';
import { ReviewReferenceReads } from './review-reference-reads.mts';

interface CaptureSpan {
  readonly capture: OpenCapture;
  readonly since: readonly LoggedProcedureRecord[];
}

/**
 * Decides, from the records of a {@link ReviewProcedureLog}, what a stop does to the review and to
 * the capture in progress.
 *
 * A pull request whose review stopped, and whose reviewers were not launched again since, is left
 * out of the review's required steps and holds the review until the notice of its stop is
 * recorded. A review whose every launched pull request stopped closes once each notice is
 * recorded.
 */
export class ReviewProcedureVerdicts {
  readonly #records: readonly LoggedProcedureRecord[];

  private constructor(records: readonly LoggedProcedureRecord[]) {
    this.#records = records;
  }

  public get captureVerdict(): CaptureStopVerdict {
    const span = this.#captureSpan();
    if (span === null) {
      return { action: CaptureStopAction.None };
    }
    return span.since.some(record => record.event === ReviewProcedureEvent.Held)
      ? { action: CaptureStopAction.Discard }
      : { action: CaptureStopAction.Hold, capture: span.capture };
  }

  public get hasReachedReviewSteps(): boolean {
    return ReviewProcedureVerdicts.#hasReached(this.review);
  }

  public get latestCaptureOpen(): LoggedProcedureRecord | undefined {
    return this.#records.findLast(record => record.event === ReviewProcedureEvent.CaptureOpen);
  }

  public get latestReview(): LoggedProcedureRecord[] {
    const start = this.#records.findLastIndex(
      record => record.event === ReviewProcedureEvent.Started,
    );
    return start === -1 ? [] : this.#records.slice(start);
  }

  public get openCapture(): null | OpenCapture {
    return this.#captureSpan()?.capture ?? null;
  }

  public get review(): LoggedProcedureRecord[] {
    const { latestReview } = this;
    return latestReview.some(record => record.event === ReviewProcedureEvent.Closed)
      ? []
      : latestReview;
  }

  static #captureOf({ detail, pullRequest }: LoggedProcedureRecord): OpenCapture {
    return { pullRequest, skill: detail };
  }

  static #hasPullRequestLaunch(records: readonly LoggedProcedureRecord[]): boolean {
    return records.some(
      record =>
        ReviewProcedureEventRoles[record.event].launchesReviewer && record.pullRequest !== null,
    );
  }

  static #hasReached(review: readonly LoggedProcedureRecord[]): boolean {
    return review.some(record => ReviewProcedureEventRoles[record.event].reachesReviewSteps);
  }

  static #isClaimSettled(review: readonly LoggedProcedureRecord[]): boolean {
    const claimed = new Set(
      review.flatMap(record =>
        ReviewProcedureEventRoles[record.event].settlesClaim ? [record.pullRequest] : [],
      ),
    );
    return (
      claimed.size > 0 &&
      review.every(
        launch =>
          !ReviewProcedureEventRoles[launch.event].launchesReviewer ||
          launch.pullRequest === null ||
          claimed.has(launch.pullRequest),
      )
    );
  }

  static #isCorpusCovered(review: readonly LoggedProcedureRecord[]): boolean {
    return review.every(
      (launch, index) =>
        !ReviewProcedureEventRoles[launch.event].launchesReviewer ||
        review
          .slice(index + 1)
          .some(
            launch.pullRequest === null
              ? later => ReviewProcedureEventRoles[later.event].coversCorpus
              : later =>
                  ReviewProcedureEventRoles[later.event].coversCorpus &&
                  later.pullRequest === launch.pullRequest,
          ),
    );
  }

  static #isDefectsSettled(review: readonly LoggedProcedureRecord[]): boolean {
    if (review.some(record => record.event === ReviewProcedureEvent.StepRefused)) {
      return true;
    }
    const composed = review.findLast(record => record.event === ReviewProcedureEvent.Composed);
    if (composed === undefined) {
      return review.some(record => ReviewProcedureEventRoles[record.event].settlesDefects);
    }
    const defects = composed.detail ?? '';
    return ReviewProcedureVerdicts.#isPartStatus(defects) && PartStatuses[defects].isSettled;
  }

  static #isNoReaderReview(review: readonly LoggedProcedureRecord[]): boolean {
    return (
      review.some(record => record.event === ReviewProcedureEvent.NoReaderDue) &&
      !review.some(record => ReviewProcedureEventRoles[record.event].showsReaderDue)
    );
  }

  static #isPartStatus(field: string): field is PartStatus {
    return Object.hasOwn(PartStatuses, field);
  }

  static #isReviewerSettled(review: readonly LoggedProcedureRecord[]): boolean {
    if (review.some(record => ReviewProcedureEventRoles[record.event].settlesReviewer)) {
      return true;
    }
    const emptied = review.findIndex(record => record.event === ReviewProcedureEvent.MainListEmpty);
    return (
      emptied !== -1 &&
      review.findLastIndex(record => record.event === ReviewProcedureEvent.RuleReviewer) > emptied
    );
  }

  static #isStepSettled(
    step: RequiredReviewStep,
    review: readonly LoggedProcedureRecord[],
  ): boolean {
    switch (step) {
      case ReviewProcedureEvent.Claimed:
        return ReviewProcedureVerdicts.#isClaimSettled(review);
      case ReviewProcedureEvent.CodeReview:
        return ReviewProcedureVerdicts.#isDefectsSettled(review);
      case ReviewProcedureEvent.Composed:
        return review.some(record => record.event === step);
      case ReviewProcedureEvent.CorpusCovered:
        return ReviewProcedureVerdicts.#isCorpusCovered(review);
      case ReviewProcedureEvent.Reviewer:
        return ReviewProcedureVerdicts.#isReviewerSettled(review);
    }
  }

  static #isStopNoticed(pullRequest: number, review: readonly LoggedProcedureRecord[]): boolean {
    return ReviewProcedureVerdicts.#sinceStopOf(pullRequest, review).some(
      record => record.event === ReviewProcedureEvent.StopNoticed,
    );
  }

  static #recordsBesideStopsOf(
    review: readonly LoggedProcedureRecord[],
    stopped: readonly number[],
  ): LoggedProcedureRecord[] {
    const stoppedPullRequests = new Set(stopped);
    return review.filter(
      record => record.pullRequest === null || !stoppedPullRequests.has(record.pullRequest),
    );
  }

  static #sinceStopOf(
    pullRequest: number,
    review: readonly LoggedProcedureRecord[],
  ): LoggedProcedureRecord[] {
    const records = review.filter(
      record => record.pullRequest === null || record.pullRequest === pullRequest,
    );
    return records.slice(
      records.findLastIndex(record => record.event === ReviewProcedureEvent.ReviewStopped) + 1,
    );
  }

  static #stoppedPullRequestsOf(review: readonly LoggedProcedureRecord[]): number[] {
    return [
      ...new Set(
        review
          .filter(record => record.event === ReviewProcedureEvent.ReviewStopped)
          .flatMap(({ pullRequest }) => (pullRequest === null ? [] : [pullRequest])),
      ),
    ].filter(
      pullRequest =>
        !ReviewProcedureVerdicts.#sinceStopOf(pullRequest, review).some(
          record => ReviewProcedureEventRoles[record.event].launchesReviewer,
        ),
    );
  }

  static #unreadReferencesOf(
    review: readonly LoggedProcedureRecord[],
    transcript: IReviewTranscript | null,
  ): readonly ReviewReference[] {
    if (transcript === null) {
      return [];
    }
    return ReviewReferenceReads.of({ review, transcript }).unread;
  }

  #captureSpan(): CaptureSpan | null {
    const opened = this.latestCaptureOpen;
    if (opened === undefined) {
      return null;
    }
    const since = this.#records.slice(this.#records.lastIndexOf(opened) + 1);
    return since.some(record => ReviewProcedureEventRoles[record.event].endsCapture)
      ? null
      : { capture: ReviewProcedureVerdicts.#captureOf(opened), since };
  }

  public static of(records: readonly LoggedProcedureRecord[]): ReviewProcedureVerdicts {
    return new ReviewProcedureVerdicts(records);
  }

  public holdingCapture(transcript: ISessionTranscript): null | OpenCapture {
    const opened = this.latestCaptureOpen;
    return opened === undefined || transcript.hasTypedPromptAfter(opened.promptId)
      ? null
      : ReviewProcedureVerdicts.#captureOf(opened);
  }

  public reviewVerdict(transcript: IReviewTranscript | null): ReviewStopVerdict {
    const { review } = this;
    if (!ReviewProcedureVerdicts.#hasReached(review)) {
      return { action: ReviewStopAction.None };
    }
    if (ReviewProcedureVerdicts.#isNoReaderReview(review)) {
      return { action: ReviewStopAction.Close };
    }
    const lastStep = review.findLast(
      record => ReviewProcedureEventRoles[record.event].countsAsStep,
    );
    if (lastStep !== undefined && ReviewProcedureEventRoles[lastStep.event].releasesHold) {
      return { action: ReviewStopAction.Close };
    }
    const stopped = ReviewProcedureVerdicts.#stoppedPullRequestsOf(review);
    const stopNoticeOwedFor = stopped.filter(
      pullRequest => !ReviewProcedureVerdicts.#isStopNoticed(pullRequest, review),
    );
    const stepRecords = ReviewProcedureVerdicts.#recordsBesideStopsOf(review, stopped);
    if (stopped.length > 0 && !ReviewProcedureVerdicts.#hasPullRequestLaunch(stepRecords)) {
      return stopNoticeOwedFor.length === 0
        ? { action: ReviewStopAction.Close }
        : { action: ReviewStopAction.Hold, missing: [], stopNoticeOwedFor, unread: [] };
    }
    const missing = RequiredReviewSteps.filter(
      step => !ReviewProcedureVerdicts.#isStepSettled(step, stepRecords),
    );
    const unread = ReviewProcedureVerdicts.#unreadReferencesOf(review, transcript);
    return missing.length === 0 && unread.length === 0 && stopNoticeOwedFor.length === 0
      ? { action: ReviewStopAction.Close }
      : { action: ReviewStopAction.Hold, missing, stopNoticeOwedFor, unread };
  }
}
