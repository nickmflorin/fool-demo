import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { stdout } from '@larder/node-lib/output/stdout';
import { hasCode } from '@tooling/lib/errors';

import type {
  IReviewProcedureLog,
  IReviewTranscript,
  LoggedProcedureRecord,
  OpenCapture,
  RecordCaptureOpenOptions,
  RecordClaimSkippedOptions,
  RecordComposedOptions,
  RecordCorpusCoveredOptions,
  RecordPostedCommentOptions,
  RecordReaderLaunchOptions,
  RecordResumedOptions,
  RecordStartOptions,
  RecordStoppedOptions,
  ReviewerOutcome,
  ReviewProcedureLogOptions,
  StopVerdict,
} from './types.mts';
import type {
  PlainReviewProcedureEvent,
  ReviewProcedureRecord,
} from '../../../../config/pull-requests/review-procedure-events.mts';
import type { ISessionTranscript } from '../../../claude/index.mts';

import {
  ReviewClaimCommentBody,
  ReviewProcedureEvent,
  ReviewProcedureEventRoles,
  ReviewStopNoticeOpening,
} from '../../../../config/pull-requests/review-procedure-events.mts';
import { Lazy } from '../../../base/lazy.mts';
import { pathSegmentOf } from '../path-segment.mts';

import { CaptureStopAction, ReviewStopAction } from './constants.mts';
import { ReviewProcedureVerdicts } from './review-procedure-verdicts.mts';

const ReviewEvents: ReadonlySet<string> = new Set(Object.values(ReviewProcedureEvent));

const LedgerFieldSeparator = '\t';

const PullRequestNumberPattern = /^\d+$/;

const ReportersSuffix = '.reporters';

type ReviewerOutcomeEvent =
  | typeof ReviewProcedureEvent.ReviewerFailed
  | typeof ReviewProcedureEvent.ReviewerReported;

const ReviewStopEvents = Object.freeze({
  [ReviewStopAction.Close]: ReviewProcedureEvent.Closed,
  [ReviewStopAction.Hold]: ReviewProcedureEvent.Held,
  [ReviewStopAction.None]: null,
} as const satisfies Record<ReviewStopAction, null | PlainReviewProcedureEvent>);

const CaptureStopEvents = Object.freeze({
  [CaptureStopAction.Discard]: ReviewProcedureEvent.Discarded,
  [CaptureStopAction.Hold]: ReviewProcedureEvent.Held,
  [CaptureStopAction.None]: null,
} as const satisfies Record<CaptureStopAction, null | PlainReviewProcedureEvent>);

/**
 * Keeps one session's log of its `pr-reviewing` review procedure and of the captures review skills
 * open, one record per line.
 *
 * A review's start replaces the log but keeps its latest capture-open record, so that an agent
 * invoking `pr-reviewing` cannot erase a capture's hold.
 *
 * Every other record is appended rather than read and rewritten, because Claude Code runs the hooks
 * of the calls one message issues concurrently, and a read followed by a rewrite would drop a
 * record made between the two.
 */
export class ReviewProcedureLog implements IReviewProcedureLog {
  readonly #directory: string;
  readonly #sessionId: string;
  readonly #ledgerPath = new Lazy((): string =>
    join(this.#directory, pathSegmentOf(this.#sessionId)),
  );

  private constructor({ directory, sessionId }: ReviewProcedureLogOptions) {
    this.#directory = directory;
    this.#sessionId = sessionId;
  }

  public get readerSessionIds(): readonly string[] {
    return [
      ...new Set([
        this.#sessionId,
        ...this.#verdicts()
          .review.filter(record => record.event === ReviewProcedureEvent.Resumed)
          .flatMap(({ detail }) => (detail === null ? [] : [detail])),
      ]),
    ];
  }

  static #isReviewEvent(field: string): field is ReviewProcedureEvent {
    return ReviewEvents.has(field);
  }

  static #lineOf({ detail, event, promptId, pullRequest }: LoggedProcedureRecord): string {
    if (promptId !== null) {
      return `${[event, pullRequest ?? '', detail, promptId].join(LedgerFieldSeparator)}\n`;
    }
    if (detail !== null) {
      return `${[event, pullRequest ?? '', detail].join(LedgerFieldSeparator)}\n`;
    }
    return pullRequest === null ? `${event}\n` : `${event}${LedgerFieldSeparator}${pullRequest}\n`;
  }

  static #recordsOf(line: string): LoggedProcedureRecord[] {
    const fields = line.split(LedgerFieldSeparator);
    const event = fields.at(0);
    const pullRequest = fields.at(1) ?? '';
    return event !== undefined && ReviewProcedureLog.#isReviewEvent(event)
      ? [
          {
            detail: fields.at(2) ?? null,
            event,
            promptId: fields.at(3) ?? null,
            pullRequest: PullRequestNumberPattern.test(pullRequest) ? Number(pullRequest) : null,
          },
        ]
      : [];
  }

  /**
   * Creates an agent's outcome marker, or reports false where the marker already exists.
   *
   * Claude Code can run the `SubagentHandback` and `SubagentStop` hooks of one agent at once, so
   * the marker is created exclusively and only one of the two records the agent's outcome.
   */
  static #tryCreateMarker(path: string): boolean {
    try {
      writeFileSync(path, '', { flag: 'wx' });
      return true;
    } catch (error) {
      if (hasCode(error, 'EEXIST')) {
        return false;
      }
      throw error;
    }
  }

  #append(record: LoggedProcedureRecord): void {
    mkdirSync(this.#directory, { recursive: true });
    appendFileSync(this.#ledgerPath.value, ReviewProcedureLog.#lineOf(record));
  }

  #openReviewFor(event: ReviewProcedureEvent, startedAt: string): void {
    if (ReviewProcedureEventRoles[event].opensReview && !this.isReviewInProgress()) {
      this.#replaceWithStart(startedAt);
    }
  }

  #recordReviewerOutcome(
    { agentId, pullRequest }: ReviewerOutcome,
    event: ReviewerOutcomeEvent,
  ): void {
    const reportersDirectory = `${this.#ledgerPath.value}${ReportersSuffix}`;
    mkdirSync(reportersDirectory, { recursive: true });
    const marker = join(reportersDirectory, pathSegmentOf(agentId));
    if (!ReviewProcedureLog.#tryCreateMarker(marker)) {
      return;
    }
    try {
      appendFileSync(
        this.#ledgerPath.value,
        ReviewProcedureLog.#lineOf({ detail: null, event, promptId: null, pullRequest }),
      );
    } catch (error) {
      rmSync(marker, { force: true });
      throw error;
    }
  }

  #records(): LoggedProcedureRecord[] {
    if (!existsSync(this.#ledgerPath.value)) {
      return [];
    }
    return readFileSync(this.#ledgerPath.value, 'utf8')
      .split('\n')
      .flatMap(line => ReviewProcedureLog.#recordsOf(line));
  }

  #replaceWithStart(startedAt: null | string): void {
    const { latestCaptureOpen } = this.#verdicts();
    const start = {
      detail: startedAt,
      event: ReviewProcedureEvent.Started,
      promptId: null,
      pullRequest: null,
    };
    mkdirSync(this.#directory, { recursive: true });
    writeFileSync(
      this.#ledgerPath.value,
      (latestCaptureOpen === undefined ? [start] : [latestCaptureOpen, start])
        .map(record => ReviewProcedureLog.#lineOf(record))
        .join(''),
    );
  }

  #verdicts(): ReviewProcedureVerdicts {
    return ReviewProcedureVerdicts.of(this.#records());
  }

  public static at(
    directory: string,
    { sessionId }: Omit<ReviewProcedureLogOptions, 'directory'>,
  ): ReviewProcedureLog {
    return new ReviewProcedureLog({ directory, sessionId });
  }

  public hasReachedReviewSteps(): boolean {
    return this.#verdicts().hasReachedReviewSteps;
  }

  public holdingCapture(transcript: ISessionTranscript): null | OpenCapture {
    return this.#verdicts().holdingCapture(transcript);
  }

  public isCaptureOpenFor(pullRequest: number): boolean {
    try {
      return this.openCapture()?.pullRequest === pullRequest;
    } catch (error) {
      stdout.warn('The review-procedure script read no ledger', { cause: error });
      return false;
    }
  }

  public isReviewInProgress(): boolean {
    try {
      const { length } = this.reviewEvents();
      return length > 0;
    } catch (error) {
      stdout.warn('The review-procedure script read no ledger', { cause: error });
      return false;
    }
  }

  public latestReviewEvents(): ReviewProcedureEvent[] {
    return this.latestReviewRecords().map(record => record.event);
  }

  public latestReviewRecords(): ReviewProcedureRecord[] {
    return this.#verdicts().latestReview.map(({ detail, promptId, ...record }) => record);
  }

  public openCapture(): null | OpenCapture {
    return this.#verdicts().openCapture;
  }

  public record(event: PlainReviewProcedureEvent): void {
    if (event === ReviewProcedureEvent.Started) {
      this.#replaceWithStart(null);
      return;
    }
    this.#append({ detail: null, event, promptId: null, pullRequest: null });
  }

  public recordCaptureOpen({ promptId, pullRequest, skill }: RecordCaptureOpenOptions): void {
    this.#append({
      detail: skill,
      event: ReviewProcedureEvent.CaptureOpen,
      promptId,
      pullRequest,
    });
  }

  public recordClaimSkipped({ pullRequest, reason, startedAt }: RecordClaimSkippedOptions): void {
    this.#openReviewFor(ReviewProcedureEvent.ClaimSkipped, startedAt);
    this.#append({
      detail: reason,
      event: ReviewProcedureEvent.ClaimSkipped,
      promptId: null,
      pullRequest,
    });
  }

  public recordComposed({ defects, pullRequest }: RecordComposedOptions): void {
    this.#append({
      detail: defects,
      event: ReviewProcedureEvent.Composed,
      promptId: null,
      pullRequest,
    });
  }

  public recordCorpusCovered({ pullRequest }: RecordCorpusCoveredOptions): void {
    this.#append({
      detail: null,
      event: ReviewProcedureEvent.CorpusCovered,
      promptId: null,
      pullRequest,
    });
  }

  public recordPostedComment({ body, pullRequest, startedAt }: RecordPostedCommentOptions): void {
    if (body.trim() === ReviewClaimCommentBody) {
      this.#openReviewFor(ReviewProcedureEvent.Claimed, startedAt);
      this.#append({
        detail: null,
        event: ReviewProcedureEvent.Claimed,
        promptId: null,
        pullRequest,
      });
      return;
    }
    if (body.trimStart().startsWith(ReviewStopNoticeOpening)) {
      this.#append({
        detail: null,
        event: ReviewProcedureEvent.StopNoticed,
        promptId: null,
        pullRequest,
      });
    }
  }

  public recordResumed({
    hasDefects,
    hasLeadReport,
    pullRequest,
    sessionIds,
    startedAt,
  }: RecordResumedOptions): void {
    this.#openReviewFor(ReviewProcedureEvent.Resumed, startedAt);
    for (const sessionId of new Set(sessionIds)) {
      this.#append({
        detail: sessionId,
        event: ReviewProcedureEvent.Resumed,
        promptId: null,
        pullRequest,
      });
    }
    if (hasLeadReport) {
      this.#append({
        detail: null,
        event: ReviewProcedureEvent.LeadCarried,
        promptId: null,
        pullRequest,
      });
    }
    if (hasDefects) {
      this.#append({
        detail: null,
        event: ReviewProcedureEvent.DefectsCarried,
        promptId: null,
        pullRequest,
      });
    }
  }

  public recordReviewerFailure(outcome: ReviewerOutcome): void {
    this.#recordReviewerOutcome(outcome, ReviewProcedureEvent.ReviewerFailed);
  }

  public recordReviewerLaunch({ pullRequest, startedAt }: RecordReaderLaunchOptions): void {
    this.#openReviewFor(ReviewProcedureEvent.Reviewer, startedAt);
    this.#append({
      detail: null,
      event: ReviewProcedureEvent.Reviewer,
      promptId: null,
      pullRequest,
    });
  }

  public recordReviewerReport(outcome: ReviewerOutcome): void {
    this.#recordReviewerOutcome(outcome, ReviewProcedureEvent.ReviewerReported);
  }

  public recordRuleReviewerLaunch({ pullRequest, startedAt }: RecordReaderLaunchOptions): void {
    this.#openReviewFor(ReviewProcedureEvent.RuleReviewer, startedAt);
    this.#append({
      detail: null,
      event: ReviewProcedureEvent.RuleReviewer,
      promptId: null,
      pullRequest,
    });
  }

  public recordStart({ startedAt }: RecordStartOptions): void {
    this.#replaceWithStart(startedAt);
  }

  public recordStop({ capture, review }: StopVerdict): void {
    for (const event of new Set([
      ReviewStopEvents[review.action],
      CaptureStopEvents[capture.action],
    ])) {
      if (event !== null) {
        this.record(event);
      }
    }
  }

  public recordStopped({ cause, pullRequest }: RecordStoppedOptions): void {
    this.#append({
      detail: cause,
      event: ReviewProcedureEvent.ReviewStopped,
      promptId: null,
      pullRequest,
    });
  }

  public reviewEvents(): ReviewProcedureEvent[] {
    return this.#verdicts().review.map(record => record.event);
  }

  public stopVerdict(transcript: IReviewTranscript | null): StopVerdict {
    const verdicts = this.#verdicts();
    return {
      capture: verdicts.captureVerdict,
      review: verdicts.reviewVerdict(transcript),
    };
  }
}
