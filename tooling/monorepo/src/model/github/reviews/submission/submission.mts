import type { Result } from '@tooling/lib/errors';

import type {
  AddedItems,
  AnsweredLedger,
  AnsweredLedgerOptions,
  ConclusionPlan,
  DiffStepOptions,
  FoldedRound,
  HeldStepOptions,
  ItemlessSubmissionOptions,
  LockedSubmissionStep,
  PlannedStepOptions,
  PlannedSubmissionStep,
  PostingPlanOptions,
  PostingStepOptions,
  PostSubmissionStep,
  PublishingDecision,
  ReAnchoredLedger,
  RereadAfterPostOptions,
  ReviewableStepOptions,
  ReviewStateFacts,
  ReviewSubmissionDependencies,
  SubmissionError,
  SubmissionReport,
  SubmissionRequest,
  SubmissionStep,
} from './types.mts';
import type { ItemKey } from '../ledger/index.mts';
import type { ReviewStateInput } from '../types.mts';

import { FeedbackInventory, FeedbackKind } from '../feedback/index.mts';
import {
  DropReason,
  ledgerKeyOf,
  PendingState,
  PostMode,
  PullRequestState,
  Readiness,
  ReviewLedger,
  RoundMode,
  WithholdReasonOfClosedState,
} from '../ledger/index.mts';
import { StoredRoundDiffKind } from '../patch-id-delta/index.mts';
import { ReviewPostingRoute } from '../posting/index.mts';
import { OpenEarlierFindings } from '../re-review/index.mts';
import {
  EventRoundAction,
  PlainRoundAction,
  ReasonedRoundAction,
  ReviewableState,
} from '../review-state/index.mts';

import {
  OutcomeOfHeldAction,
  OutcomeOfPostMode,
  SubmissionOutcome,
  SubmissionRead,
  SubmissionRefusal,
  SubmissionRefusalOfPreflightRefusal,
  SubmissionStepKind,
  UnsetReportFields,
} from './constants.mts';
import { SubmissionReadError, UnreconciledReviewError } from './errors.mts';
import { PostedDuplicates } from './posted-duplicates.mts';
import { ReviewPublication } from './review-publication.mts';
import { ReviewStateReading } from './review-state-reading.mts';
import { RoundContents } from './round-contents.mts';
import { SubmissionContext } from './submission-context.mts';

/**
 * Reconciles a pull request's review ledger with GitHub, then creates, holds or submits one review
 * round, planned from the pull request's review state.
 *
 * A run re-anchors the ledger's items to the pull request's head and saves the ledger before it
 * plans the round. A run that finds the latest round rebased reports the items' anchors rather than
 * posting.
 *
 * A ready round on a pull request whose changes the reviewer requested posts a request for changes
 * while any of the reviewer's earlier fix or blocking findings stays open, whatever the round's own
 * findings. A run that posts nothing plans from a draft pull request as it plans from an open one.
 *
 * A run records the request's lead section on its round, and the review it posts opens with it.
 *
 * Before a post, the run drops the round's pending items that repeat another pending item, and the
 * report names their keys. After a post, it repairs the duplicates the posted review carries, and
 * the report names what it repaired and what it could only report.
 *
 * A pending review that holds the author's own notes is never deleted, because the notes belong to
 * the author.
 *
 * A submission is refused in each of these cases, among others:
 *
 * 1. **Read-only ledger**: {@link ReviewLedger.readWritable} finds the ledger read-only, and the
 *    refusal comes before any GitHub call or posting record.
 * 2. **Self proposal**: a self round carries a proposal, which is refused before the round is
 *    posted or held and is never written to the ledger.
 * 3. **Unanswered feedback**: feedback waits for a reply on another author's pull request, or
 *    before a pending post on the viewer's own. A submit on the viewer's own pull request posts
 *    anyway, and the report names that feedback.
 *
 * The report names the path a quarantined ledger's corrupt file was moved to, on an empty diff as
 * well, so that a person can find and recover the file. It also names the stored items whose anchor
 * the pull request's diff no longer holds, so that none of them goes without a line comment unseen.
 */
export class ReviewSubmission {
  readonly #dependencies: ReviewSubmissionDependencies;

  private constructor(dependencies: ReviewSubmissionDependencies) {
    this.#dependencies = dependencies;
  }

  static #carriesSelfProposal({ items, mode }: SubmissionRequest): boolean {
    switch (mode) {
      case RoundMode.Draft:
      case RoundMode.Peer:
        return false;
      case RoundMode.Self:
        return items.some(item => item.kind === FeedbackKind.Proposal);
    }
  }

  static #contentsOf(context: SubmissionContext, ledger: ReviewLedger): RoundContents {
    return RoundContents.of({
      diffLines: context.diffLines,
      headSha: context.reading.headSha,
      items: context.request.items,
      lead: context.request.lead,
      ledger,
      openEarlierFindings: ReviewSubmission.#openEarlierFindingsOf(context, ledger),
    });
  }

  static #foldedDuplicates(added: AddedItems): FoldedRound {
    const droppable = new Set(
      added.ledger.pendingItems.flatMap(({ key, state }): ItemKey[] => {
        switch (state) {
          case PendingState.Drafted:
          case PendingState.Withheld:
            return [key];
          case PendingState.OnGithubPending:
          case PendingState.Posting:
            return [];
        }
      }),
    );
    const repeated = added.ledger
      .duplicatePendingItemsOf(added.round)
      .flatMap(pair => (droppable.has(pair.repeated) ? [pair.repeated] : []));
    if (repeated.length === 0) {
      return { added, foldedDuplicates: [] };
    }
    const dropped = added.ledger.drop(repeated, DropReason.Superseded);
    /* istanbul ignore next -- the repeated keys come only from the drafted or withheld items, the
       two states a drop accepts without an overruling name. Permanent: an invariant guard. */
    if (dropped.error) {
      throw new Error(
        "The round's repeated drafted or withheld items could not be dropped as superseded.",
        { cause: dropped.error },
      );
    }
    const folded = new Set(repeated);
    return {
      added: {
        ...added,
        keys: added.keys.filter(key => !folded.has(key)),
        ledger: dropped.data,
        offeredKeys: added.offeredKeys.filter(key => !folded.has(key)),
      },
      foldedDuplicates: repeated,
    };
  }

  static #inputOf(
    { reading, request }: SubmissionContext,
    facts: ReviewStateFacts,
  ): ReviewStateInput {
    switch (request.post) {
      case null:
      case PostMode.Pending:
      case PostMode.Submit:
        return reading.inputOf(facts);
      case PostMode.None:
        return reading.ledgerOnlyInputOf(facts);
    }
  }

  static #openEarlierFindingsOf(
    { reading }: SubmissionContext,
    ledger: ReviewLedger,
  ): OpenEarlierFindings {
    return OpenEarlierFindings.of({
      closed: ledger.record.closed,
      isOwnPullRequest: reading.isOwnPullRequest,
      threads: reading.threads,
    });
  }

  static #reportStepOf(report: SubmissionReport): Result<SubmissionStep, never> {
    return { data: { kind: SubmissionStepKind.Report, report } };
  }

  /**
   * Decides whether a post in this mode waits until the unanswered feedback has its replies.
   *
   * GitHub refuses a thread reply while the viewer's pending review stands, so creating one shuts
   * those replies out until it is submitted or discarded. A review already standing on the viewer's
   * own pull request has shut them out whether or not this post waits.
   */
  static #waitsForReplies(
    mode: PublishingDecision['mode'],
    { isOwnPullRequest, pendingReview }: ReviewStateReading,
  ): boolean {
    switch (mode) {
      case PostMode.Pending:
        return !isOwnPullRequest || pendingReview === null;
      case PostMode.Submit:
        return !isOwnPullRequest;
    }
  }

  /**
   * Records a review submitted with an event and none of the round's items as the round's
   * submission.
   */
  static #withItemlessSubmission(
    ledger: ReviewLedger,
    { round, written: { event, postedItems, review } }: ItemlessSubmissionOptions,
  ): ReviewLedger {
    if (event === null || postedItems.length > 0) {
      return ledger;
    }
    const recorded = ledger.submittedWithoutItems(round, { event, githubReviewId: review.id });
    /* istanbul ignore if -- unreachable by construction: the round posted from is live, and a post
       of no items leaves its state as it was, so it admits the submission. */
    if (recorded.error) {
      throw recorded.error;
    }
    return recorded.data;
  }

  #answeredLedger(
    ledger: ReviewLedger,
    { context, round }: AnsweredLedgerOptions,
  ): Result<AnsweredLedger, SubmissionError> {
    const inventory = this.#inventoryOf(ledger, context);
    if (inventory.error) {
      return { error: inventory.error };
    }
    return ReviewSubmission.#contentsOf(context, ledger).answered({
      round,
      unanswered: inventory.data.unanswered,
    });
  }

  #concluded(
    context: SubmissionContext,
    conclusion: ConclusionPlan,
  ): Result<SubmissionReport, SubmissionError> {
    const deleted = this.#publicationOf(context).deletePending(conclusion.pendingReview);
    if (deleted.error) {
      return { error: deleted.error };
    }
    return ReviewLedger.locked(
      context.key,
      this.#dependencies.ledger,
      (ledger): Result<SubmissionReport, SubmissionError> => {
        const withheldItems = ledger.pendingItems.flatMap(({ key, state }): ItemKey[] => {
          switch (state) {
            case PendingState.Drafted:
              return [key];
            case PendingState.OnGithubPending:
            case PendingState.Posting:
            case PendingState.Withheld:
              return [];
          }
        });
        const closed =
          ledger.record.closedAt === null
            ? ledger.close(conclusion.state)
            : ledger.withhold(withheldItems, WithholdReasonOfClosedState[conclusion.state]);
        if (closed.error) {
          return { error: closed.error };
        }
        const saved = closed.data.save();
        if (saved.error) {
          return { error: saved.error };
        }
        return {
          data: {
            ...UnsetReportFields,
            outcome: SubmissionOutcome.Routed,
            plan: PlainRoundAction.RouteToIssueOrReply,
            reason: null,
            withheldItems,
          },
        };
      },
    );
  }

  #diffStep(
    { anchors, ledger }: ReAnchoredLedger,
    { context, diff }: DiffStepOptions,
  ): Result<SubmissionStep, SubmissionError> {
    switch (diff.kind) {
      case StoredRoundDiffKind.Changed:
        return this.#plannedStep(ledger, { context, headMoved: true });
      case StoredRoundDiffKind.Rebased:
        return ReviewSubmission.#reportStepOf({
          ...UnsetReportFields,
          anchors,
          outcome: SubmissionOutcome.Rebased,
          reason: null,
          round: diff.round,
        });
      case StoredRoundDiffKind.Unmoved:
        return this.#plannedStep(ledger, { context, headMoved: false });
    }
  }

  #heldStep(
    ledger: ReviewLedger,
    { context, plan }: HeldStepOptions,
  ): Result<SubmissionStep, SubmissionError> {
    const added = ReviewSubmission.#contentsOf(context, ledger).addedRound({
      context,
      plan: plan.action,
      post: PostMode.None,
    });
    /* istanbul ignore if -- unreachable by construction: a held plan reuses the live round where
       there is one, startRound refuses no round, and either round admits items. */
    if (added.error) {
      return { error: added.error };
    }
    const withheldItems = added.data.ledger.draftedAmong(added.data.offeredKeys);
    const withheld = added.data.ledger.withhold(withheldItems, plan.reason);
    /* istanbul ignore if -- unreachable by construction: withhold is handed only drafts, and
       withhold accepts exactly those. */
    if (withheld.error) {
      return { error: withheld.error };
    }
    const saved = withheld.data.save();
    if (saved.error) {
      return { error: saved.error };
    }
    return ReviewSubmission.#reportStepOf({
      ...UnsetReportFields,
      outcome: OutcomeOfHeldAction[plan.action],
      plan: plan.action,
      reason: plan.reason,
      round: added.data.round,
      withheldItems,
    });
  }

  #inventoryOf(
    ledger: ReviewLedger,
    context: SubmissionContext,
  ): Result<FeedbackInventory, SubmissionError> {
    const feedback = this.#dependencies.github.getPullRequestFeedback({
      ...context.request,
      participants: { author: context.reading.author, viewer: context.reading.viewer },
    });
    if (feedback.error) {
      return {
        error: new SubmissionReadError({
          cause: feedback.error,
          pullRequest: context.request.pullRequest,
          read: SubmissionRead.Feedback,
        }),
      };
    }
    return {
      data: FeedbackInventory.of({
        ...feedback.data,
        claimedCommentIds: ledger.reviewClaimedCommentIds,
        ledgerAvailability: ledger.availability,
        threads: context.reading.threads,
      }),
    };
  }

  #plannedStep(
    ledger: ReviewLedger,
    { context, headMoved }: PlannedStepOptions,
  ): Result<SubmissionStep, SubmissionError> {
    const inventory = this.#inventoryOf(ledger, context);
    if (inventory.error) {
      return { error: inventory.error };
    }
    const contents = ReviewSubmission.#contentsOf(context, ledger);
    const facts = {
      claimedCommentIds: ledger.reviewClaimedCommentIds,
      findings: contents.findings,
      headMoved,
      isForced: context.request.force,
      isReady:
        ledger.readiness({
          answeredRowIds: inventory.data.answeredRowIds,
          isReviewRequested: context.reading.isReviewRequested,
        }) === Readiness.Ready,
      openEarlierFindings: ReviewSubmission.#openEarlierFindingsOf(context, ledger).count,
      recordedReviewIds: ledger.recordedReviewIds,
    };
    const input = ReviewSubmission.#inputOf(context, facts);
    switch (input.pullRequest) {
      case PullRequestState.Closed:
      case PullRequestState.Merged:
        return {
          data: {
            conclusion: {
              pendingReview: contents.ownPendingReviewOf(context.reading),
              state: input.pullRequest,
            },
            kind: SubmissionStepKind.Conclude,
          },
        };
      case PullRequestState.Draft:
      case PullRequestState.Open:
        return this.#reviewableStep(ledger, { context, input });
    }
  }

  #posted(
    context: SubmissionContext,
    { foldedDuplicates, posting, unanswered }: PostSubmissionStep,
  ): Result<SubmissionReport, SubmissionError> {
    const fields = {
      ...UnsetReportFields,
      foldedDuplicates,
      plan: posting.plan,
      round: posting.round,
      unanswered,
    };
    if (
      posting.mode === PostMode.Pending &&
      posting.existingReview !== null &&
      posting.isOnExistingReview
    ) {
      return {
        data: {
          ...fields,
          outcome: SubmissionOutcome.Pending,
          reason: null,
          reviewId: posting.existingReview.reviewId,
        },
      };
    }
    const written = this.#publicationOf(context).post(posting);
    if (written.error) {
      return { error: written.error };
    }
    const reviewId = written.data.review.id;
    const reread = this.#rereadAfterPost(context, { reviewId });
    if (reread.error) {
      return { error: reread.error };
    }
    const duplicates = PostedDuplicates.at(this.#dependencies).repairedIn({
      reading: reread.data,
      request: context.request,
      reviewId,
    });
    const settled =
      duplicates.repaired.length > 0
        ? this.#rereadAfterPost(context, { duplicates, reviewId })
        : reread;
    if (settled.error) {
      return { error: settled.error };
    }
    const adopted = ReviewLedger.locked(context.key, this.#dependencies.ledger, ledger =>
      ReviewSubmission.#withItemlessSubmission(ledger, {
        round: posting.round,
        written: written.data,
      }).reconciledAndSaved(settled.data.snapshotOf(context.patchId)),
    );
    if (adopted.error) {
      return {
        error: new UnreconciledReviewError({
          cause: adopted.error,
          duplicates,
          reviewId: written.data.review.id,
        }),
      };
    }
    return {
      data: {
        ...fields,
        duplicates,
        event: written.data.event,
        findings: adopted.data.findings,
        locationReadFailure: written.data.locationReadError?.message ?? null,
        outcome: OutcomeOfPostMode[posting.mode],
        postedItems: written.data.postedItems,
        reason: null,
        reviewId,
      },
    };
  }

  #postingPlanOf({
    added,
    context,
    decision,
    foldedDuplicates,
    ledger,
    plan,
    unanswered,
  }: PostingPlanOptions): Result<SubmissionStep, never> {
    const posting = ReviewSubmission.#contentsOf(context, ledger).postingOf({
      newKeys: new Set(added.keys),
      offeredKeys: added.offeredKeys,
      reading: context.reading,
      round: added.round,
    });
    const shared = { ...posting, plan, round: added.round };
    switch (decision.mode) {
      case PostMode.Pending:
        return {
          data: {
            foldedDuplicates,
            kind: SubmissionStepKind.Post,
            posting: { ...shared, mode: decision.mode },
            unanswered,
          },
        };
      case PostMode.Submit:
        if (posting.body.trim() === '') {
          return ReviewSubmission.#reportStepOf({
            ...UnsetReportFields,
            foldedDuplicates,
            outcome: SubmissionOutcome.Refused,
            plan,
            reason: SubmissionRefusal.EmptyBody,
            round: added.round,
            unanswered,
          });
        }
        return {
          data: {
            foldedDuplicates,
            kind: SubmissionStepKind.Post,
            posting: { ...shared, event: decision.event, mode: decision.mode },
            unanswered,
          },
        };
    }
  }

  #postingStep(
    ledger: ReviewLedger,
    { context, input, plan }: PostingStepOptions,
  ): Result<SubmissionStep, SubmissionError> {
    const contents = ReviewSubmission.#contentsOf(context, ledger);
    const fields = { ...UnsetReportFields, plan: plan.action };
    const decision = context.postingDecisionOf({ contents, input, plan });
    if (decision.refusal !== undefined) {
      return ReviewSubmission.#reportStepOf({
        ...fields,
        outcome: SubmissionOutcome.Refused,
        reason: decision.refusal,
      });
    }
    const added = contents.addedRound({ context, plan: plan.action, post: decision.mode });
    if (added.error) {
      return { error: added.error };
    }
    if (decision.mode === PostMode.None) {
      const saved = added.data.ledger.save();
      if (saved.error) {
        return { error: saved.error };
      }
      return ReviewSubmission.#reportStepOf({
        ...fields,
        outcome: SubmissionOutcome.LedgerOnly,
        reason: null,
        round: added.data.round,
      });
    }
    decision.mode satisfies typeof PostMode.Pending | typeof PostMode.Submit;
    const { added: folded, foldedDuplicates } = ReviewSubmission.#foldedDuplicates(added.data);
    const released = folded.ledger.release(
      folded.ledger.pendingItems.flatMap(({ key, round, state }): ItemKey[] => {
        switch (state) {
          case PendingState.Drafted:
          case PendingState.OnGithubPending:
          case PendingState.Posting:
            return [];
          case PendingState.Withheld:
            return round === folded.round ? [key] : [];
        }
      }),
    );
    /* istanbul ignore if -- unreachable by construction: release is handed only withheld items,
       and release accepts exactly those. */
    if (released.error) {
      return { error: released.error };
    }
    const answered = this.#answeredLedger(released.data, { context, round: folded.round });
    if (answered.error) {
      return { error: answered.error };
    }
    if (
      answered.data.unanswered.length > 0 &&
      ReviewSubmission.#waitsForReplies(decision.mode, context.reading)
    ) {
      return ReviewSubmission.#reportStepOf({
        ...fields,
        foldedDuplicates,
        outcome: SubmissionOutcome.Refused,
        reason: SubmissionRefusal.UnansweredItems,
        round: folded.round,
        unanswered: answered.data.unanswered,
      });
    }
    return this.#postingPlanOf({
      ...answered.data,
      added: folded,
      context,
      decision,
      foldedDuplicates,
      plan: plan.action,
    });
  }

  #publicationOf(context: SubmissionContext): ReviewPublication {
    return ReviewPublication.of({
      headSha: context.reading.headSha,
      request: context.request,
      route: ReviewPostingRoute.at({
        client: this.#dependencies.github,
        cwd: this.#dependencies.cwd,
        ledger: this.#dependencies.ledger,
      }),
    });
  }

  #reportOf(
    context: SubmissionContext,
    step: SubmissionStep,
  ): Result<SubmissionReport, SubmissionError> {
    switch (step.kind) {
      case SubmissionStepKind.Conclude:
        return this.#concluded(context, step.conclusion);
      case SubmissionStepKind.Post:
        return this.#posted(context, step);
      case SubmissionStepKind.Report:
        return { data: step.report };
    }
  }

  #rereadAfterPost(
    context: SubmissionContext,
    { duplicates, reviewId }: RereadAfterPostOptions,
  ): Result<ReviewStateReading, UnreconciledReviewError> {
    const { data, error } = ReviewStateReading.read(this.#dependencies.github, context.request);
    if (error) {
      return { error: new UnreconciledReviewError({ cause: error, duplicates, reviewId }) };
    }
    return { data };
  }

  #reviewableStep(
    ledger: ReviewLedger,
    { context, input }: ReviewableStepOptions,
  ): Result<SubmissionStep, SubmissionError> {
    const { plan } = ReviewableState.of(input);
    const fields = { ...UnsetReportFields, plan: plan.action };
    if (ReviewSubmission.#carriesSelfProposal(context.request)) {
      return ReviewSubmission.#reportStepOf({
        ...fields,
        outcome: SubmissionOutcome.Refused,
        reason: SubmissionRefusal.ProposalOnSelfReview,
      });
    }
    switch (plan.action) {
      case EventRoundAction.RequestChanges:
      case EventRoundAction.SupersedeApproval:
      case EventRoundAction.SupplementBlocking:
      case PlainRoundAction.ExtendPending:
      case PlainRoundAction.FirstRound:
      case PlainRoundAction.ReApprove:
      case PlainRoundAction.ReReviewRound:
        return this.#postingStep(ledger, { context, input, plan });
      case PlainRoundAction.ApproveOrAsk:
      case PlainRoundAction.Ask:
        if (context.request.confirmedEvent !== null) {
          return this.#postingStep(ledger, { context, input, plan });
        }
        return ReviewSubmission.#reportStepOf({
          ...fields,
          outcome: SubmissionOutcome.Ask,
          reason: null,
        });
      case PlainRoundAction.Refuse:
        return ReviewSubmission.#reportStepOf({
          ...fields,
          outcome: SubmissionOutcome.Refused,
          reason: SubmissionRefusalOfPreflightRefusal[plan.refusal],
        });
      case ReasonedRoundAction.LedgerOnly:
      case ReasonedRoundAction.Withhold:
        return this.#heldStep(ledger, { context, plan });
    }
  }

  #stepOf(
    ledger: ReviewLedger,
    context: SubmissionContext,
  ): Result<PlannedSubmissionStep, SubmissionError> {
    const { diff } = context.patchIds.deltaAgainst(ledger.record.rounds.at(-1), {
      headSha: context.reading.headSha,
    });
    const saved = context.savedReAnchoring(ledger, this.#dependencies.git);
    if (saved.error) {
      return { error: saved.error };
    }
    const { unplacedItems } = ReviewSubmission.#contentsOf(context, saved.data.ledger);
    const step = this.#diffStep(saved.data, { context, diff });
    if (step.error) {
      return { error: step.error };
    }
    return {
      data: {
        findings: saved.data.findings,
        openEarlierFindings: ReviewSubmission.#openEarlierFindingsOf(context, saved.data.ledger)
          .count,
        step: step.data,
        unplacedItems,
      },
    };
  }

  public static at(dependencies: ReviewSubmissionDependencies): ReviewSubmission {
    return new ReviewSubmission(dependencies);
  }

  public run(request: SubmissionRequest): Result<SubmissionReport, SubmissionError> {
    const writable = ReviewLedger.readWritable(ledgerKeyOf(request), this.#dependencies.ledger);
    if (writable.error) {
      return { error: writable.error };
    }
    const read = SubmissionContext.read(request, this.#dependencies);
    if (read.error) {
      return { error: read.error };
    }
    const context = read.data;
    if (context === null) {
      return {
        data: {
          ...UnsetReportFields,
          outcome: SubmissionOutcome.EmptyDiff,
          quarantinedPath: writable.data.quarantinedPath,
          reason: null,
        },
      };
    }
    const { data, error } = ReviewLedger.lockedWritable(
      context.key,
      this.#dependencies.ledger,
      (ledger): Result<LockedSubmissionStep, SubmissionError> => {
        const step = this.#stepOf(ledger, context);
        if (step.error) {
          return { error: step.error };
        }
        return {
          data: {
            ...step.data,
            quarantinedPath: writable.data.quarantinedPath ?? ledger.quarantinedPath,
          },
        };
      },
    );
    if (error) {
      return { error };
    }
    const reported = this.#reportOf(context, data.step);
    if (reported.error) {
      return { error: reported.error };
    }
    return {
      data: {
        ...reported.data,
        findings: [...data.findings, ...reported.data.findings],
        openEarlierFindings: data.openEarlierFindings,
        quarantinedPath: data.quarantinedPath,
        unplacedItems: data.unplacedItems,
      },
    };
  }
}
