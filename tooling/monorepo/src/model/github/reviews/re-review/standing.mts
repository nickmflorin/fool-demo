import { DateTime } from 'luxon';
import type { Result } from '@tooling/lib/errors';

import type {
  CommitsSinceInput,
  ReReviewInput,
  ReReviewOutcome,
  ReReviewReadReviewInput,
  ReReviewReviewInput,
  ReReviewSource,
  ReReviewStandingDocument,
  ReReviewStandingReadOptions,
  ReReviewThread,
} from './types.mts';
import type { ReReviewVerdict } from '../../../../config/pull-requests/landing.mts';
import type { FeedbackCommentInput, FeedbackThreadInput } from '../feedback/types.mts';

import { ReReviewVerdictLabels } from '../../../../config/pull-requests/landing.mts';
import { Lazy } from '../../../base/lazy.mts';

const StandingReviewStates: ReadonlySet<string> = new Set([
  'APPROVED',
  'CHANGES_REQUESTED',
  'DISMISSED',
]);

const NoCommitsSince: CommitsSinceInput = { commits: [], isRewritten: false };

const millisOf = (timestamp: string): number => DateTime.fromISO(timestamp).toMillis();

export class ReReviewStanding {
  readonly #input: ReReviewInput;
  readonly #threads = new Lazy((): ReReviewThread[] =>
    this.#input.threads.flatMap(thread => {
      const opening = thread.comments.at(0);
      return opening?.author === this.#input.viewer ? [this.#threadOf(thread, opening)] : [];
    }),
  );
  readonly #answeredCount = new Lazy(
    (): number => this.#threads.value.filter(thread => thread.isAnswered).length,
  );
  readonly #hasPushed = new Lazy(
    (): boolean =>
      this.#input.commitsSince.isRewritten || this.#input.commitsSince.commits.length > 0,
  );
  readonly #isOwnCommitsOnly = new Lazy(
    (): boolean =>
      !this.#input.commitsSince.isRewritten &&
      this.#input.commitsSince.commits.length > 0 &&
      this.#input.commitsSince.commits.every(commit => commit.authorLogin === this.#input.viewer),
  );
  readonly #standingReview = new Lazy((): null | ReReviewReviewInput =>
    this.#input.reviews
      .filter(review => StandingReviewStates.has(review.state))
      .reduce<null | ReReviewReviewInput>(
        (latest, review) =>
          latest === null || millisOf(review.submittedAt) > millisOf(latest.submittedAt)
            ? review
            : latest,
        null,
      ),
  );
  readonly #outcome = new Lazy((): ReReviewOutcome => {
    if (this.#input.author === this.#input.viewer) {
      return { kind: 'skipped', reason: 'own' };
    }
    const review = this.#standingReview.value;
    if (review === null) {
      return { kind: 'skipped', reason: 'no-verdict' };
    }
    if (review.state === 'APPROVED') {
      return { kind: 'skipped', reason: 'approved' };
    }
    return { entry: this.#entryOf(review), kind: 'standing' };
  });

  private constructor(input: ReReviewInput) {
    this.#input = input;
  }

  public get commitHeadlines(): string[] {
    return this.#input.commitsSince.commits.map(({ headline }) => headline);
  }

  public get line(): string {
    const { outcome } = this;
    switch (outcome.kind) {
      case 'skipped':
        return `skipped #${this.#input.number}: ${outcome.reason}`;
      case 'standing':
        return this.#lineOf(outcome.entry);
    }
  }

  public get number(): number {
    return this.#input.number;
  }

  public get outcome(): ReReviewOutcome {
    return this.#outcome.value;
  }

  #entryOf(review: ReReviewReviewInput): ReReviewStandingDocument {
    const verdict = this.#verdictOf(review);
    return {
      answeredThreads: this.#answeredCount.value,
      author: this.#input.author,
      commitsSince: this.#input.commitsSince.commits.length,
      isDraft: this.#input.isDraft,
      isReviewedHead: review.commitSha === this.#input.headSha,
      isRewritten: this.#input.commitsSince.isRewritten,
      label: ReReviewVerdictLabels[verdict],
      number: this.#input.number,
      reviewedCommit: review.commitSha,
      threads: this.#threads.value,
      title: this.#input.title,
      totalThreads: this.#threads.value.length,
      verdict,
    };
  }

  #isAnsweredSince(review: ReReviewReviewInput): boolean {
    if (this.#threads.value.length === 0) {
      return this.#input.comments.some(
        comment =>
          comment.author === this.#input.author &&
          millisOf(comment.createdAt) > millisOf(review.submittedAt),
      );
    }
    return this.#answeredCount.value === this.#threads.value.length;
  }

  #lineOf(entry: ReReviewStandingDocument): string {
    const commitNoun = entry.commitsSince === 1 ? 'commit' : 'commits';
    const commits = `${entry.commitsSince} ${commitNoun} since`;
    const rewritten = entry.isRewritten ? ', history rewritten' : '';
    const answered = `${entry.answeredThreads}/${entry.totalThreads} threads answered`;
    const heading = `#${entry.number} ${entry.author} ${entry.verdict}: ${entry.label}`;
    return `${heading} (${answered}, ${commits}${rewritten})`;
  }

  #threadOf(thread: FeedbackThreadInput, opening: FeedbackCommentInput): ReReviewThread {
    const lastViewer = thread.comments.findLastIndex(
      comment => comment.author === this.#input.viewer,
    );
    const lastAuthor = thread.comments.findLastIndex(
      comment => comment.author === this.#input.author,
    );
    return {
      isAnswered: thread.isResolved || lastAuthor > lastViewer,
      latestAuthorReply:
        thread.comments.findLast(comment => comment.author === this.#input.author)?.body ?? null,
      line: thread.line,
      openingText: opening.body,
      path: thread.path,
    };
  }

  #verdictOf(review: ReReviewReviewInput): ReReviewVerdict {
    if (this.#isOwnCommitsOnly.value) {
      return 'own-commits';
    }
    if (this.#input.isReviewRequested || this.#isAnsweredSince(review)) {
      return 'ready';
    }
    if (this.#answeredCount.value > 0) {
      return 'partial';
    }
    if (this.#hasPushed.value) {
      return 'pushed-unanswered';
    }
    return 'waiting';
  }

  /**
   * Finds the commit the latest submitted review of the given reviews was made on.
   *
   * @returns {null | string} The commit, or `null` where no review carries both a commit and a
   *   submit time.
   */
  public static latestReviewedCommitOf(
    reviews: readonly Pick<ReReviewReadReviewInput, 'commitSha' | 'submittedAt'>[],
  ): null | string {
    return (
      reviews.reduce<null | Pick<ReReviewReviewInput, 'commitSha' | 'submittedAt'>>(
        (latest, { commitSha, submittedAt }) => {
          if (commitSha === null || submittedAt === null) {
            return latest;
          }
          return latest === null || millisOf(submittedAt) > millisOf(latest.submittedAt)
            ? { commitSha, submittedAt }
            : latest;
        },
        null,
      )?.commitSha ?? null
    );
  }

  public static of(input: ReReviewInput): ReReviewStanding {
    return new ReReviewStanding(input);
  }

  public static ofSource(
    source: ReReviewSource,
    commitsSince: CommitsSinceInput | null,
  ): ReReviewStanding {
    return new ReReviewStanding({
      ...source,
      commitsSince: commitsSince ?? NoCommitsSince,
      reviews: source.reviews.flatMap(({ body, commitSha, state, submittedAt }) =>
        commitSha === null || submittedAt === null ? [] : [{ body, commitSha, state, submittedAt }],
      ),
    });
  }

  /**
   * Reads the re-review standing of one pull request from GitHub, returning the error of the
   * first read that fails.
   */
  public static read({
    github,
    number,
    owner,
    repo,
    title,
  }: ReReviewStandingReadOptions): Result<ReReviewStanding, Error> {
    const coordinates = { owner, pullRequest: number, repo };
    const state = github.getReviewState(coordinates);
    if (state.error !== undefined) {
      return state;
    }
    const feedback = github.getPullRequestFeedback({
      ...coordinates,
      participants: { author: state.data.author, viewer: state.data.viewer },
    });
    if (feedback.error !== undefined) {
      return feedback;
    }
    const source = {
      author: state.data.author,
      comments: feedback.data.comments,
      headSha: state.data.headSha,
      isDraft: state.data.isDraft,
      isReviewRequested: state.data.isReviewRequested,
      number,
      reviews: state.data.reviews,
      threads: state.data.threads,
      title,
      viewer: state.data.viewer,
    };
    const base = ReReviewStanding.reviewedCommitOf(source);
    if (base === null) {
      return { data: ReReviewStanding.ofSource(source, null) };
    }
    const commitsSince = github.getCommitsSince({
      base,
      head: state.data.headSha,
      owner,
      repo,
    });
    if (commitsSince.error !== undefined) {
      return commitsSince;
    }
    return { data: ReReviewStanding.ofSource(source, commitsSince.data) };
  }

  public static reviewedCommitOf(source: ReReviewSource): null | string {
    const { outcome } = ReReviewStanding.ofSource(source, null);
    return outcome.kind === 'standing' ? outcome.entry.reviewedCommit : null;
  }
}
