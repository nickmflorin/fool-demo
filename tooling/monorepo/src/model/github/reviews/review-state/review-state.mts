import type { ClassifiedRoundPlan } from '../preflight/types.mts';
import type { ReviewStateInput } from '../types.mts';

import { Lazy } from '../../../base/lazy.mts';
import { PullRequestState } from '../ledger/index.mts';

import { RouteToIssueOrReplyPlan } from './constants.mts';
import { ReviewableState } from './reviewable-state.mts';

/**
 * Plans the action a review round takes from the state of the pull request and of the viewer's
 * review, with the refusal where the action refuses the round.
 */
export class ReviewState {
  readonly #plan: Lazy<ClassifiedRoundPlan>;

  private constructor(input: ReviewStateInput) {
    this.#plan = new Lazy(() => ReviewState.#planOf(input));
  }

  public get plan(): ClassifiedRoundPlan {
    return this.#plan.value;
  }

  static #planOf(input: ReviewStateInput): ClassifiedRoundPlan {
    switch (input.pullRequest) {
      case PullRequestState.Closed:
      case PullRequestState.Merged:
        return RouteToIssueOrReplyPlan;
      case PullRequestState.Draft:
        return ReviewableState.of(input).plan;
      case PullRequestState.Open:
        return ReviewableState.of(input).plan;
    }
  }

  public static of(input: ReviewStateInput): ReviewState {
    return new ReviewState(input);
  }
}
