import type { ReviewableClassifiedPlan } from '../preflight/types.mts';
import type { ReviewableStateInput } from '../submission/index.mts';
import type { ReviewStateInput } from '../types.mts';

import { Lazy } from '../../../base/lazy.mts';
import { PullRequestState, ReviewEvent, WithholdReason } from '../ledger/index.mts';

import {
  DismissedRefusePlan,
  DraftVerdictRefusePlan,
  EventRoundAction,
  FindingsTier,
  FirstRoundPlan,
  HeadMovedRefusePlan,
  HumanNotesRefusePlan,
  PlainRoundAction,
  ReApprovePlan,
  ReasonedRoundAction,
  RequestChangesPlan,
  ReReviewPlan,
  ViewerPending,
  ViewerVerdict,
} from './constants.mts';

/**
 * Plans the action a review round takes on an open or draft pull request from the state of the
 * pull request and of the viewer's review, with the refusal where the action refuses the round.
 */
export class ReviewableState {
  readonly #plan: Lazy<ReviewableClassifiedPlan>;

  private constructor(input: ReviewableStateInput) {
    this.#plan = new Lazy(() => ReviewableState.#planOfPending(input));
  }

  public get plan(): ReviewableClassifiedPlan {
    return this.#plan.value;
  }

  static #planOfApproved(
    input: Extract<ReviewStateInput, { readonly verdict: typeof ViewerVerdict.Approved }>,
  ): ReviewableClassifiedPlan {
    if (input.headMoved) {
      return ReviewableState.#planOfApprovedWithHeadMoved(input);
    }
    switch (input.findings) {
      case FindingsTier.Blocking:
        return { action: EventRoundAction.SupersedeApproval, event: ReviewEvent.RequestChanges };
      case FindingsTier.Fix:
        return { action: PlainRoundAction.Ask };
      case FindingsTier.Nit:
        return ReApprovePlan;
      case FindingsTier.None:
        return { action: ReasonedRoundAction.Withhold, reason: WithholdReason.ApprovalStands };
    }
  }

  static #planOfApprovedWithHeadMoved({
    isForced,
    isReady,
  }: Extract<
    ReviewStateInput,
    { readonly headMoved: true; readonly verdict: typeof ViewerVerdict.Approved }
  >): ReviewableClassifiedPlan {
    return isForced || isReady ? ReReviewPlan : HeadMovedRefusePlan;
  }

  static #planOfChangesRequested(
    input: Extract<ReviewStateInput, { readonly verdict: typeof ViewerVerdict.ChangesRequested }>,
  ): ReviewableClassifiedPlan {
    if (!input.isReady) {
      return ReviewableState.#planOfSubmittedNotReady(input);
    }
    switch (input.findings) {
      case FindingsTier.Blocking:
      case FindingsTier.Fix:
        return RequestChangesPlan;
      case FindingsTier.Nit:
      case FindingsTier.None:
        return input.openEarlierFindings > 0
          ? RequestChangesPlan
          : { action: PlainRoundAction.ApproveOrAsk };
    }
  }

  static #planOfDismissedStale({
    headMoved,
    isForced,
    isReady,
  }: Extract<
    ReviewStateInput,
    { readonly verdict: typeof ViewerVerdict.DismissedStale }
  >): ReviewableClassifiedPlan {
    if (isForced || isReady) {
      return ReReviewPlan;
    }
    return headMoved ? HeadMovedRefusePlan : DismissedRefusePlan;
  }

  static #planOfNoPending(
    input: Extract<ReviewStateInput, { readonly pending: typeof ViewerPending.None }>,
  ): ReviewableClassifiedPlan {
    switch (input.pullRequest) {
      case PullRequestState.Draft:
        return ReviewableState.#planOfVerdictOnDraft(input);
      case PullRequestState.Open:
        return ReviewableState.#planOfVerdict(input);
    }
  }

  static #planOfPending(
    input: Extract<ReviewStateInput, { readonly pending: ViewerPending }>,
  ): ReviewableClassifiedPlan {
    switch (input.pending) {
      case ViewerPending.HumanNotes:
        return input.isOwnPullRequest
          ? { action: ReasonedRoundAction.LedgerOnly, reason: WithholdReason.OwnNotesStand }
          : HumanNotesRefusePlan;
      case ViewerPending.None:
        return ReviewableState.#planOfNoPending(input);
      case ViewerPending.ReviewItems:
        return { action: PlainRoundAction.ExtendPending };
    }
  }

  static #planOfSubmittedNotReady(
    input: Extract<
      ReviewStateInput,
      { readonly isReady: false; readonly verdict: typeof ViewerVerdict.ChangesRequested }
    >,
  ): ReviewableClassifiedPlan {
    if (input.headMoved) {
      return input.isForced ? ReReviewPlan : HeadMovedRefusePlan;
    }
    switch (input.findings) {
      case FindingsTier.Blocking:
        return {
          action: EventRoundAction.SupplementBlocking,
          event: ReviewEvent.RequestChanges,
        };
      case FindingsTier.Fix:
      case FindingsTier.Nit:
        return input.isForced
          ? { action: EventRoundAction.RequestChanges, event: ReviewEvent.RequestChanges }
          : { action: ReasonedRoundAction.Withhold, reason: WithholdReason.NotReady };
      case FindingsTier.None:
        return { action: ReasonedRoundAction.Withhold, reason: WithholdReason.NotReady };
    }
  }

  static #planOfVerdict(
    input: Extract<
      ReviewStateInput,
      {
        readonly pending: typeof ViewerPending.None;
        readonly pullRequest: typeof PullRequestState.Open;
      }
    >,
  ): ReviewableClassifiedPlan {
    switch (input.verdict) {
      case null:
        return FirstRoundPlan;
      case ViewerVerdict.Approved:
        return ReviewableState.#planOfApproved(input);
      case ViewerVerdict.ChangesRequested:
        return ReviewableState.#planOfChangesRequested(input);
      case ViewerVerdict.DismissedStale:
        return ReviewableState.#planOfDismissedStale(input);
    }
  }

  static #planOfVerdictOnDraft(
    input: Extract<
      ReviewStateInput,
      {
        readonly pending: typeof ViewerPending.None;
        readonly pullRequest: typeof PullRequestState.Draft;
      }
    >,
  ): ReviewableClassifiedPlan {
    if (input.isForced) {
      return ReviewableState.#planOfVerdict(input.round);
    }
    switch (input.verdict) {
      case null:
        return FirstRoundPlan;
      case ViewerVerdict.Approved:
      case ViewerVerdict.ChangesRequested:
      case ViewerVerdict.DismissedStale:
        return DraftVerdictRefusePlan;
    }
  }

  public static of(input: ReviewableStateInput): ReviewableState {
    return new ReviewableState(input);
  }
}
