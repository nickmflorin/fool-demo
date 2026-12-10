import type { Result } from '@tooling/lib/errors';

import type {
  ISubmissionGitHub,
  PendingReviewClaims,
  ReviewablePullRequestState,
  ReviewStateFacts,
  ReviewStateReadFailure,
  ReviewStateReadOptions,
} from './types.mts';
import type {
  ReviewStateOptions,
  ReviewStateRead,
  ViewerReview,
  ViewerReviewComment,
} from '../../client/index.mts';
import type { GithubComment, GithubReview, GithubSnapshot, Hash, Sha } from '../ledger/index.mts';
import type { ReviewStateInput } from '../types.mts';

import { Lazy } from '../../../base/index.mts';
import { ReviewStateName } from '../../client/index.mts';
import {
  GithubReviewState,
  PullRequestState,
  ReplyStateKind,
  ResolvedFrom,
} from '../ledger/index.mts';
import { ViewerPending, ViewerVerdict } from '../review-state/index.mts';

import {
  ConcludedPullRequestStateOfClient,
  ReviewEventOfReviewState,
  SubmissionRead,
  ViewerVerdictOfReviewState,
} from './constants.mts';
import { SubmissionReadError } from './errors.mts';

/**
 * Owns one read of a pull request's review state on GitHub, and what a review submission or
 * preflight derives from it for the ledger and the review-state input.
 */
export class ReviewStateReading {
  readonly #read: ReviewStateRead;
  readonly #pendingReview = new Lazy(
    () => this.#read.reviews.findLast(({ state }) => state === ReviewStateName.Pending) ?? null,
  );
  readonly #pullRequestState = new Lazy(
    (): PullRequestState =>
      ConcludedPullRequestStateOfClient[this.#read.state] ??
      (this.#read.isDraft ? PullRequestState.Draft : PullRequestState.Open),
  );
  readonly #reviews = new Lazy((): readonly GithubReview[] =>
    this.#read.reviews.flatMap(review =>
      ReviewStateReading.#counts(review) ? [this.#reviewOf(review)] : [],
    ),
  );
  readonly #verdict = new Lazy((): (typeof ViewerVerdictOfReviewState)[ReviewStateName] => {
    const latest = this.#read.reviews.findLast(
      ({ state }) => ViewerVerdictOfReviewState[state] !== null,
    );
    return latest === undefined ? null : ViewerVerdictOfReviewState[latest.state];
  });

  private constructor(read: ReviewStateRead) {
    this.#read = read;
  }

  /**
   * The login of the pull request's author.
   */
  public get author(): string {
    return this.#read.author;
  }

  public get baseSha(): Sha {
    return this.#read.baseSha;
  }

  public get headSha(): Sha {
    return this.#read.headSha;
  }

  public get isOwnPullRequest(): boolean {
    return this.#read.viewer === this.#read.author;
  }

  public get isReviewRequested(): boolean {
    return this.#read.isReviewRequested;
  }

  public get pendingReview(): null | ViewerReview {
    return this.#pendingReview.value;
  }

  public get pullRequestState(): PullRequestState {
    return this.#pullRequestState.value;
  }

  /**
   * The pull request's review threads, as this read swept them.
   */
  public get threads(): ReviewStateRead['threads'] {
    return this.#read.threads;
  }

  /**
   * The login of the signed-in viewer.
   */
  public get viewer(): string {
    return this.#read.viewer;
  }

  /**
   * The viewer's reviews of the pull request, pending ones included, as this read swept them.
   */
  public get viewerReviews(): ReviewStateRead['reviews'] {
    return this.#read.reviews;
  }

  static #changesRequestedInputOf(
    facts: ReviewStateFacts,
  ): Extract<ReviewStateInput, { readonly verdict: typeof ViewerVerdict.ChangesRequested }> {
    const base = {
      pending: ViewerPending.None,
      pullRequest: PullRequestState.Open,
      verdict: ViewerVerdict.ChangesRequested,
    } as const;
    if (facts.isReady) {
      return {
        ...base,
        findings: facts.findings,
        isReady: true,
        openEarlierFindings: facts.openEarlierFindings,
      };
    }
    return facts.headMoved
      ? { ...base, headMoved: true, isForced: facts.isForced, isReady: false }
      : {
          ...base,
          findings: facts.findings,
          headMoved: false,
          isForced: facts.isForced,
          isReady: false,
        };
  }

  /**
   * Converts a comment GitHub reported into the ledger's shape, anchored at the commit the comment
   * was written on.
   *
   * GitHub moves a comment's `line` as the pull request's head moves, so only its original line and
   * commit say where it was written.
   */
  static #commentOf({ anchor, body, id, isReply, placement }: ViewerReviewComment): GithubComment {
    return {
      anchor:
        anchor === null
          ? null
          : {
              headSha: anchor.commitSha,
              line: anchor.line,
              outdated: false,
              path: anchor.path,
              side: anchor.side,
            },
      body,
      id,
      isReply,
      ...ReviewStateReading.#threadOf(placement),
    };
  }

  static #counts({ body, comments, state }: ViewerReview): boolean {
    switch (state) {
      case ReviewStateName.Approved:
      case ReviewStateName.ChangesRequested:
      case ReviewStateName.Commented:
      case ReviewStateName.Dismissed:
        return body.trim() !== '' || comments.some(({ isReply }) => !isReply);
      case ReviewStateName.Pending:
        return true;
    }
  }

  static #threadOf(
    placement: ViewerReviewComment['placement'],
  ): Pick<GithubComment, 'replyState' | 'threadId'> {
    if (placement === null) {
      return { replyState: { state: ReplyStateKind.Open }, threadId: null };
    }
    return {
      replyState: placement.isResolved
        ? { from: ResolvedFrom.Fixed, state: ReplyStateKind.Resolved }
        : { state: ReplyStateKind.Open },
      threadId: placement.threadId,
    };
  }

  #openInputOf(facts: ReviewStateFacts): Extract<
    ReviewStateInput,
    {
      readonly pending: typeof ViewerPending.None;
      readonly pullRequest: typeof PullRequestState.Open;
    }
  > {
    const base = { pending: ViewerPending.None, pullRequest: PullRequestState.Open } as const;
    const verdict = this.#verdict.value;
    switch (verdict) {
      case null:
        return { ...base, verdict: null };
      case ViewerVerdict.Approved:
        return facts.headMoved
          ? { ...base, headMoved: true, isForced: facts.isForced, isReady: facts.isReady, verdict }
          : { ...base, findings: facts.findings, headMoved: false, verdict };
      case ViewerVerdict.ChangesRequested:
        return ReviewStateReading.#changesRequestedInputOf(facts);
      case ViewerVerdict.DismissedStale:
        return {
          ...base,
          headMoved: facts.headMoved,
          isForced: facts.isForced,
          isReady: facts.isReady,
          verdict,
        };
    }
  }

  #reviewableInputOf(
    pullRequest: ReviewablePullRequestState,
    facts: ReviewStateFacts,
  ): ReviewStateInput {
    const pending = this.pendingOf(facts);
    switch (pending) {
      case ViewerPending.HumanNotes:
        return { isOwnPullRequest: this.isOwnPullRequest, pending, pullRequest };
      case ViewerPending.None:
        return this.#unpendingInputOf(pullRequest, facts);
      case ViewerPending.ReviewItems:
        return { pending, pullRequest };
    }
  }

  #reviewOf(review: ViewerReview): GithubReview {
    const comments = review.comments.map(comment => ReviewStateReading.#commentOf(comment));
    if (review.state === ReviewStateName.Pending) {
      return { comments, id: review.id, state: GithubReviewState.Pending };
    }
    review.state satisfies
      | typeof ReviewStateName.Approved
      | typeof ReviewStateName.ChangesRequested
      | typeof ReviewStateName.Commented
      | typeof ReviewStateName.Dismissed;
    return {
      comments,
      event: ReviewEventOfReviewState[review.state],
      id: review.id,
      state: GithubReviewState.Submitted,
    };
  }

  #unpendingInputOf(
    pullRequest: ReviewablePullRequestState,
    facts: ReviewStateFacts,
  ): ReviewStateInput {
    switch (pullRequest) {
      case PullRequestState.Draft:
        if (facts.isForced && this.#verdict.value !== null) {
          return {
            isForced: true,
            pending: ViewerPending.None,
            pullRequest,
            round: this.#openInputOf(facts),
          };
        }
        return {
          isForced: false,
          pending: ViewerPending.None,
          pullRequest,
          verdict: this.#verdict.value,
        };
      case PullRequestState.Open:
        return this.#openInputOf(facts);
    }
  }

  public static of(read: ReviewStateRead): ReviewStateReading {
    return new ReviewStateReading(read);
  }

  public static read<Failure extends Error>(
    github: ISubmissionGitHub,
    options: ReviewStateReadOptions<Failure>,
  ): Result<ReviewStateReading, Failure>;
  public static read(
    github: ISubmissionGitHub,
    options: ReviewStateOptions,
  ): Result<ReviewStateReading, SubmissionReadError>;
  /**
   * Reads a pull request's review state from GitHub, failing with the error the options' mapper
   * builds, or with a {@link SubmissionReadError} where the options carry no mapper.
   */
  public static read(
    github: ISubmissionGitHub,
    options: ReviewStateOptions | ReviewStateReadOptions<Error>,
  ): Result<ReviewStateReading, Error> {
    const failureOf =
      'failureOf' in options
        ? options.failureOf
        : (failure: ReviewStateReadFailure): SubmissionReadError =>
            new SubmissionReadError({ ...failure, pullRequest: options.pullRequest });
    const read = github.getReviewState(options);
    if (read.error) {
      return { error: failureOf({ cause: read.error, read: SubmissionRead.ReviewState }) };
    }
    return { data: ReviewStateReading.of(read.data) };
  }

  public inputOf(facts: ReviewStateFacts): ReviewStateInput {
    const pullRequest = this.pullRequestState;
    switch (pullRequest) {
      case PullRequestState.Closed:
      case PullRequestState.Merged:
        return { pullRequest };
      case PullRequestState.Draft:
      case PullRequestState.Open:
        return this.#reviewableInputOf(pullRequest, facts);
    }
  }

  /**
   * Builds the review-state input for a run that posts nothing, reading a draft pull request as an
   * open one and every other state as {@link ReviewStateReading.inputOf} does.
   */
  public ledgerOnlyInputOf(facts: ReviewStateFacts): ReviewStateInput {
    switch (this.pullRequestState) {
      case PullRequestState.Closed:
      case PullRequestState.Merged:
      case PullRequestState.Open:
        return this.inputOf(facts);
      case PullRequestState.Draft:
        return this.#reviewableInputOf(PullRequestState.Open, facts);
    }
  }

  /**
   * Classifies what the viewer's pending review holds, by what the ledger records of it.
   *
   * A person can write a pending review's body by hand, so a body alone never shows that this tool
   * wrote the review, and the ledger's record of the write is the only proof.
   */
  public pendingOf({ claimedCommentIds, recordedReviewIds }: PendingReviewClaims): ViewerPending {
    const pending = this.pendingReview;
    if (pending === null) {
      return ViewerPending.None;
    }
    if (pending.comments.length === 0) {
      return pending.body.trim() === '' || recordedReviewIds.has(pending.id)
        ? ViewerPending.ReviewItems
        : ViewerPending.HumanNotes;
    }
    return pending.comments.every(({ id }) => claimedCommentIds.has(id))
      ? ViewerPending.ReviewItems
      : ViewerPending.HumanNotes;
  }

  public snapshotOf(patchId: Hash | null): GithubSnapshot {
    return {
      headSha: this.#read.headSha,
      isComplete: false,
      patchId,
      reviews: this.#reviews.value,
      updatedAt: this.#read.updatedAt,
    };
  }
}
