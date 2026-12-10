import type { Result } from '@tooling/lib/errors';

import type {
  PlannedReviewState,
  PreflightDelta,
  PreflightError,
  PreflightFeedback,
  PreflightPlan,
  PreflightPlanInput,
  PreflightReport,
  PreflightReportOptions,
  PreflightRequest,
  ReviewPreflightDependencies,
  StoredDiffPlanOptions,
} from './types.mts';
import type { StoredRoundDiff } from '../patch-id-delta/index.mts';
import type { EventRoundAction, ReasonedRoundAction } from '../review-state/index.mts';
import type { ReviewStateReading, ReviewStateReadStep } from '../submission/index.mts';
import type { ReviewStateInput } from '../types.mts';

import { FeedbackInventory } from '../feedback/index.mts';
import { ledgerKeyOf, Readiness, ReviewLedger } from '../ledger/index.mts';
import { StoredRoundDiffKind } from '../patch-id-delta/index.mts';
import { OpenEarlierFindings } from '../re-review/index.mts';
import {
  FindingsTier,
  PlainRoundAction,
  PreflightDiff,
  PreflightPlanKind,
  PreflightRoundKindOfAction,
  ReviewState,
} from '../review-state/index.mts';
import { SubmissionContext, SubmissionRead } from '../submission/index.mts';

import { PreflightRead } from './constants.mts';
import { PreflightReadError } from './errors.mts';

const PreflightReadOfReviewStateStep = {
  [SubmissionRead.ReviewState]: PreflightRead.ReviewState,
} as const satisfies Record<ReviewStateReadStep, PreflightRead>;

/**
 * Plans whether and how a review round may start on a pull request, from its state on GitHub, the
 * round its ledger last stored and the reviewer's earlier findings still open, reconciling the
 * ledger as it does.
 *
 * A preflight is refused before any GitHub call where {@link ReviewLedger.readWritable} finds the
 * ledger read-only, because the preflight saves the reconciled ledger.
 *
 * The report names the path a quarantined ledger's corrupt file was moved to, on an empty diff as
 * well, so that a person can find and recover the file.
 */
export class ReviewPreflight {
  readonly #dependencies: ReviewPreflightDependencies;

  private constructor(dependencies: ReviewPreflightDependencies) {
    this.#dependencies = dependencies;
  }

  static #changedPlanOf(delta: PreflightDelta, reviewState: ReviewStateInput): PlannedReviewState {
    return {
      plan: ReviewPreflight.planOf({ delta, diff: PreflightDiff.Changed, reviewState }),
      reviewState,
    };
  }

  static #planOf(
    { kind }: StoredRoundDiff,
    { delta, reviewStateOf }: StoredDiffPlanOptions,
  ): PlannedReviewState {
    switch (kind) {
      case StoredRoundDiffKind.Changed:
        return ReviewPreflight.#changedPlanOf(delta, reviewStateOf({ headMoved: true }));
      case StoredRoundDiffKind.Rebased: {
        const reviewState = reviewStateOf({ headMoved: false });
        return {
          plan: ReviewPreflight.planOf({ diff: PreflightDiff.Rebased, reviewState }),
          reviewState,
        };
      }
      case StoredRoundDiffKind.Unmoved:
        return ReviewPreflight.#changedPlanOf(delta, reviewStateOf({ headMoved: false }));
    }
  }

  static #proceedingPlanOf({
    delta,
    reviewState,
  }: Extract<PreflightPlanInput, { readonly diff: typeof PreflightDiff.Changed }>): PreflightPlan {
    const {
      plan: { action, refusal },
    } = ReviewState.of(reviewState);
    if (action === PlainRoundAction.Refuse) {
      return { action, kind: PreflightPlanKind.Refuse, refusal };
    }
    action satisfies
      | typeof EventRoundAction.RequestChanges
      | typeof EventRoundAction.SupersedeApproval
      | typeof EventRoundAction.SupplementBlocking
      | typeof PlainRoundAction.ApproveOrAsk
      | typeof PlainRoundAction.Ask
      | typeof PlainRoundAction.ExtendPending
      | typeof PlainRoundAction.FirstRound
      | typeof PlainRoundAction.ReApprove
      | typeof PlainRoundAction.ReReviewRound
      | typeof PlainRoundAction.RouteToIssueOrReply
      | typeof ReasonedRoundAction.LedgerOnly
      | typeof ReasonedRoundAction.Withhold;
    return {
      action,
      delta,
      kind: PreflightPlanKind.Proceed,
      round: PreflightRoundKindOfAction[action],
    };
  }

  static #reportOf(
    ledger: ReviewLedger,
    {
      feedback,
      quarantinedPath,
      request,
      reviewed: { patchId, patchIds, reading },
    }: PreflightReportOptions,
  ): Result<PreflightReport, PreflightError> {
    const stored = ledger.record.rounds.at(-1);
    const saved = ledger.reconciledAndSaved(reading.snapshotOf(patchId));
    if (saved.error) {
      return { error: saved.error };
    }
    const { changedFiles, diff, unchangedFiles } = patchIds.deltaAgainst(stored, {
      headSha: reading.headSha,
    });
    const delta = { changedFiles, unchangedFiles };
    const inventory = FeedbackInventory.of({
      ...feedback,
      claimedCommentIds: saved.data.ledger.reviewClaimedCommentIds,
      ledgerAvailability: ledger.availability,
    });
    const isReady =
      saved.data.ledger.readiness({
        answeredRowIds: inventory.answeredRowIds,
        isReviewRequested: reading.isReviewRequested,
      }) === Readiness.Ready;
    const { plan, reviewState } = ReviewPreflight.#planOf(diff, {
      delta,
      reviewStateOf: ({ headMoved }) =>
        reading.inputOf({
          claimedCommentIds: saved.data.ledger.reviewClaimedCommentIds,
          findings: FindingsTier.None,
          headMoved,
          isForced: request.reReview,
          isReady,
          openEarlierFindings: OpenEarlierFindings.of({
            closed: saved.data.ledger.record.closed,
            isOwnPullRequest: reading.isOwnPullRequest,
            threads: reading.threads,
          }).count,
          recordedReviewIds: saved.data.ledger.recordedReviewIds,
        }),
    });
    return {
      data: {
        findings: saved.data.findings,
        plan,
        quarantinedPath,
        state: {
          delta,
          headSha: reading.headSha,
          isReady,
          pendingItems: saved.data.ledger.pendingItems,
          reviewState,
          unansweredIds: inventory.unanswered.ids,
        },
      },
    };
  }

  #feedback(
    request: PreflightRequest,
    reading: ReviewStateReading,
  ): Result<PreflightFeedback, PreflightReadError> {
    const feedback = this.#dependencies.github.getPullRequestFeedback({
      ...request,
      participants: { author: reading.author, viewer: reading.viewer },
    });
    if (feedback.error) {
      return {
        error: new PreflightReadError({
          cause: feedback.error,
          pullRequest: request.pullRequest,
          read: PreflightRead.Feedback,
        }),
      };
    }
    return { data: { ...feedback.data, threads: reading.threads } };
  }

  public static at(dependencies: ReviewPreflightDependencies): ReviewPreflight {
    return new ReviewPreflight(dependencies);
  }

  /**
   * Plans a review preflight's verdict on the next round from the kind of diff a pull request has
   * and the state of its review.
   */
  public static planOf(input: PreflightPlanInput): PreflightPlan {
    switch (input.diff) {
      case PreflightDiff.Changed:
        return ReviewPreflight.#proceedingPlanOf(input);
      case PreflightDiff.Empty:
        return { action: null, kind: PreflightPlanKind.EmptyDiff };
      case PreflightDiff.Rebased:
        return {
          action: ReviewState.of(input.reviewState).plan.action,
          kind: PreflightPlanKind.RebaseOnly,
        };
    }
  }

  public run(request: PreflightRequest): Result<PreflightReport, PreflightError> {
    const key = ledgerKeyOf(request);
    const writable = ReviewLedger.readWritable(key, this.#dependencies.ledger);
    if (writable.error) {
      return { error: writable.error };
    }
    const { data, error } = SubmissionContext.readReviewedPatchIds(this.#dependencies, {
      ...request,
      failureOf: ({ cause, read }) =>
        new PreflightReadError({
          cause,
          pullRequest: request.pullRequest,
          read: PreflightReadOfReviewStateStep[read],
        }),
    });
    if (error) {
      return { error };
    }
    if (data === null) {
      return {
        data: {
          findings: [],
          plan: ReviewPreflight.planOf({ diff: PreflightDiff.Empty }),
          quarantinedPath: writable.data.quarantinedPath,
          state: null,
        },
      };
    }
    const feedback = this.#feedback(request, data.reading);
    if (feedback.error) {
      return { error: feedback.error };
    }
    return ReviewLedger.lockedWritable(
      key,
      this.#dependencies.ledger,
      (ledger): Result<PreflightReport, PreflightError> =>
        ReviewPreflight.#reportOf(ledger, {
          feedback: feedback.data,
          quarantinedPath: writable.data.quarantinedPath ?? ledger.quarantinedPath,
          request,
          reviewed: data,
        }),
    );
  }
}
