import type { IReviewerLaunch } from './types.mts';

import {
  ReviewerLaunchPullRequestMark,
  ReviewerLaunchPullRequestsPattern,
  ReviewerLaunchPullRequestsSeparator,
} from '../../../../config/pull-requests/reader-drafts.mts';
import { ReviewerLaunchPullRequestPattern } from '../../../../config/pull-requests/review-procedure-events.mts';
import { Lazy } from '../../../base/lazy.mts';

/**
 * Reads the pull request, or the several pull requests, a reviewer agent's launch prompt names.
 */
export class ReviewerLaunch implements IReviewerLaunch {
  readonly #prompt: string;
  readonly #pullRequest = new Lazy((): null | number => {
    const digits = ReviewerLaunchPullRequestPattern.exec(this.#prompt)?.at(1);
    return digits === undefined ? null : Number(digits);
  });
  readonly #pullRequests = new Lazy((): readonly number[] => {
    if (this.#pullRequest.value !== null) {
      return [this.#pullRequest.value];
    }
    const list = ReviewerLaunchPullRequestsPattern.exec(this.#prompt)?.at(1);
    return list === undefined
      ? []
      : list
          .split(ReviewerLaunchPullRequestsSeparator)
          .map(item => Number(item.slice(ReviewerLaunchPullRequestMark.length)));
  });

  private constructor(prompt: string) {
    this.#prompt = prompt;
  }

  public get pullRequest(): null | number {
    return this.#pullRequest.value;
  }

  public get pullRequests(): readonly number[] {
    return this.#pullRequests.value;
  }

  public static of(prompt: string): ReviewerLaunch {
    return new ReviewerLaunch(prompt);
  }
}
