import type { Result } from '@tooling/lib/errors';

import type {
  ISubmissionGit,
  PeerSubmissionDecisionOptions,
  PostingDecision,
  PostingDecisionOptions,
  ReAnchoredLedger,
  ReviewedPatchIds,
  ReviewedPatchIdsDependencies,
  ReviewStateReadOptions,
  ReviewSubmissionDependencies,
  SavedLedgerError,
  SubmissionContextData,
  SubmissionError,
  SubmissionRequest,
} from './types.mts';
import type { DiffLines } from '../../unified-diff.mts';
import type { Hash, LedgerKey, ReviewLedger } from '../ledger/index.mts';
import type { PatchIdReadError } from '../patch-id-delta/index.mts';
import type { ReAnchoringDiffError } from '../re-anchoring/index.mts';

import { UnifiedDiff } from '../../unified-diff.mts';
import { ledgerKeyOf, PostMode, PullRequestState, ReviewEvent } from '../ledger/index.mts';
import { PatchIds } from '../patch-id-delta/index.mts';
import { ReAnchoring, ReAnchorScore } from '../re-anchoring/index.mts';

import { DefaultPostModeOfState, SubmissionRead, SubmissionRefusal } from './constants.mts';
import { SubmissionReadError } from './errors.mts';
import { ReviewStateReading } from './review-state-reading.mts';

/**
 * Owns what a review submission reads before it plans its round, with the posting decision and the
 * re-anchored ledger that follow from it.
 */
export class SubmissionContext {
  readonly #data: SubmissionContextData;

  private constructor(data: SubmissionContextData) {
    this.#data = data;
  }

  public get diffLines(): DiffLines {
    return this.#data.diffLines;
  }

  public get key(): LedgerKey {
    return this.#data.key;
  }

  public get patchId(): Hash {
    return this.#data.patchId;
  }

  public get patchIds(): PatchIds {
    return this.#data.patchIds;
  }

  public get reading(): ReviewStateReading {
    return this.#data.reading;
  }

  public get request(): SubmissionRequest {
    return this.#data.request;
  }

  get #namedEvent(): null | ReviewEvent {
    return this.request.event ?? this.request.confirmedEvent;
  }

  static #ownSubmissionDecisionOf(namedEvent: null | ReviewEvent): PostingDecision {
    switch (namedEvent) {
      case null:
      case ReviewEvent.Comment:
        return { event: ReviewEvent.Comment, mode: PostMode.Submit };
      case ReviewEvent.Approve:
      case ReviewEvent.RequestChanges:
        return { refusal: SubmissionRefusal.VerdictOnOwnPullRequest };
    }
  }

  static #peerEventDecisionOf(event: ReviewEvent): PostingDecision {
    switch (event) {
      case ReviewEvent.Approve:
      case ReviewEvent.RequestChanges:
        return { event, mode: PostMode.Submit };
      case ReviewEvent.Comment:
        return { refusal: SubmissionRefusal.CommentOnPeer };
    }
  }

  #blockingPlanDecision(): PostingDecision {
    if (this.request.confirmedEvent !== null) {
      return SubmissionContext.#peerEventDecisionOf(
        this.request.event ?? this.request.confirmedEvent,
      );
    }
    switch (this.request.event) {
      case null:
      case ReviewEvent.RequestChanges:
        return SubmissionContext.#peerEventDecisionOf(ReviewEvent.RequestChanges);
      case ReviewEvent.Approve:
      case ReviewEvent.Comment:
        return { refusal: SubmissionRefusal.EventDisagreesWithPlan };
    }
  }

  #peerSubmissionDecisionOf({ contents, plan }: PeerSubmissionDecisionOptions): PostingDecision {
    switch (plan.event) {
      case ReviewEvent.Approve:
        return SubmissionContext.#peerEventDecisionOf(this.#namedEvent ?? ReviewEvent.Approve);
      case ReviewEvent.RequestChanges:
        return this.#blockingPlanDecision();
      case undefined:
        return SubmissionContext.#peerEventDecisionOf(this.#namedEvent ?? contents.event);
    }
  }

  public static of(data: SubmissionContextData): SubmissionContext {
    return new SubmissionContext(data);
  }

  /**
   * Reads the pull request's review state, patch ids and diff that a submission plans from, or null
   * where the pull request's diff is empty.
   */
  public static read(
    request: SubmissionRequest,
    dependencies: ReviewSubmissionDependencies,
  ): Result<null | SubmissionContext, SubmissionError> {
    const { data, error } = SubmissionContext.readReviewedPatchIds(dependencies, {
      ...request,
      failureOf: failure =>
        new SubmissionReadError({ ...failure, pullRequest: request.pullRequest }),
    });
    if (error) {
      return { error };
    }
    if (data === null) {
      return { data: null };
    }
    const diff = dependencies.git.getUnifiedDiff({
      from: data.patchIds.mergeBaseSha,
      to: data.reading.headSha,
    });
    if (diff.error) {
      return {
        error: new SubmissionReadError({
          cause: diff.error,
          pullRequest: request.pullRequest,
          read: SubmissionRead.Diff,
        }),
      };
    }
    return {
      data: SubmissionContext.of({
        ...data,
        diffLines: UnifiedDiff.of(diff.data).lines,
        key: ledgerKeyOf(request),
        request,
      }),
    };
  }

  /**
   * Reads a pull request's review state and the patch ids of its diff, or null where the diff is
   * empty.
   */
  public static readReviewedPatchIds<Failure extends Error>(
    { git, github }: ReviewedPatchIdsDependencies,
    options: ReviewStateReadOptions<Failure>,
  ): Result<null | ReviewedPatchIds, Failure | PatchIdReadError> {
    const reading = ReviewStateReading.read(github, options);
    if (reading.data === undefined) {
      return { error: reading.error };
    }
    const patchIds = PatchIds.read({
      baseRef: reading.data.baseSha,
      client: git,
      headSha: reading.data.headSha,
    });
    if (patchIds.error) {
      return { error: patchIds.error };
    }
    const patchId = patchIds.data.pullRequestPatchId;
    if (patchId === null) {
      return { data: null };
    }
    return { data: { patchId, patchIds: patchIds.data, reading: reading.data } };
  }

  /**
   * Decides the post mode a review round is posted with, and the event where it submits, or the
   * refusal that stops it.
   *
   * A confirmed event is the developer's answer to an ask, such as approving anyway, so it is
   * posted over the event the plan derives. It never lifts the refusal of a verdict on the viewer's
   * own pull request, which GitHub rejects with a 422.
   */
  public postingDecisionOf({ contents, input, plan }: PostingDecisionOptions): PostingDecision {
    const mode = this.request.post ?? DefaultPostModeOfState[input.pullRequest];
    switch (mode) {
      case PostMode.None:
      case PostMode.Pending:
        if (this.#namedEvent !== null) {
          return { refusal: SubmissionRefusal.EventWithoutSubmit };
        }
        return { mode };
      case PostMode.Submit:
        if (this.reading.isOwnPullRequest) {
          return SubmissionContext.#ownSubmissionDecisionOf(this.#namedEvent);
        }
        switch (input.pullRequest) {
          case PullRequestState.Draft:
            return this.request.force
              ? this.#peerSubmissionDecisionOf({ contents, plan })
              : { refusal: SubmissionRefusal.SubmitOnDraft };
          case PullRequestState.Open:
            return this.#peerSubmissionDecisionOf({ contents, plan });
        }
    }
  }

  /**
   * Reconciles the ledger with the pull request's review state, re-anchors its items to the head
   * and saves it, with the keys of the re-anchored items by how each one's anchor scored.
   */
  public savedReAnchoring(
    ledger: ReviewLedger,
    git: ISubmissionGit,
  ): Result<ReAnchoredLedger, ReAnchoringDiffError | SavedLedgerError> {
    const { findings, ledger: reconciled } = ledger.reconcile(
      this.reading.snapshotOf(this.patchId),
    );
    const scored = ReAnchoring.of({
      git,
      items: reconciled.reAnchorItemsTo(this.reading.headSha),
    }).scoresAt(this.reading.headSha);
    if (scored.error) {
      return { error: scored.error };
    }
    const saved = reconciled.reAnchored(scored.data, { headSha: this.reading.headSha }).save();
    if (saved.error) {
      return { error: saved.error };
    }
    return {
      data: {
        anchors: scored.data.reduce<Record<ReAnchorScore, string[]>>(
          (anchors, { key, score }) => ({ ...anchors, [score]: [...anchors[score], key] }),
          { [ReAnchorScore.Holds]: [], [ReAnchorScore.Moved]: [], [ReAnchorScore.Outdated]: [] },
        ),
        findings,
        ledger: saved.data,
      },
    };
  }
}
