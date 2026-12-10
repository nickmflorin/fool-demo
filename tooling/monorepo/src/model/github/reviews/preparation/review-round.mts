import type { Result } from '@tooling/lib/errors';
import { shellQuote } from '@tooling/lib/shell';

import type {
  ReviewRewrittenRoundReadOptions,
  ReviewRoundFacts,
  ReviewRoundOptions,
  ReviewRoundRead,
  ReviewRoundReadOptions,
} from './types.mts';
import type { RevisionRange } from '../../../rebase/types.mts';

import { Lazy } from '../../../base/index.mts';
import { shortShaOf } from '../../pull-requests/index.mts';
import { ReReviewStanding } from '../re-review/index.mts';

import { ReviewRoundKind, ReviewUnformedRoundText } from './constants.mts';
import { ReviewPreparationError } from './errors.mts';

/**
 * Resolves which round of review a pull request's pinned head is due, from the latest commit the
 * viewer reviewed, and the range of the change that round reads.
 */
export class ReviewRound {
  readonly #options: ReviewRoundOptions;
  readonly #line = new Lazy((): string => this.#lineOf(this.#options.facts));
  readonly #promptText = new Lazy((): string => this.#promptTextOf(this.#options.facts));
  readonly #range = new Lazy((): string => this.#rangeOf(this.#options.facts));
  readonly #revisionRange = new Lazy(
    (): RevisionRange => this.#revisionRangeOf(this.#options.facts),
  );

  private constructor(options: ReviewRoundOptions) {
    this.#options = options;
  }

  public get facts(): ReviewRoundFacts {
    return this.#options.facts;
  }

  public get line(): string {
    return this.#line.value;
  }

  public get promptText(): string {
    return this.#promptText.value;
  }

  public get range(): string {
    return this.#range.value;
  }

  public get revisionRange(): RevisionRange {
    return this.#revisionRange.value;
  }

  /**
   * The paths a rewritten round's interdiff changed, which narrow what the round reads, or `null`
   * where the round reads every file its range changes.
   */
  public get scope(): null | readonly string[] {
    switch (this.#options.facts.kind) {
      case ReviewRoundKind.First:
      case ReviewRoundKind.FollowUp:
      case ReviewRoundKind.Unformed:
        return null;
      case ReviewRoundKind.Rewritten:
        return this.#options.facts.paths;
    }
  }

  private static countOf(count: number, noun: string): string {
    return count === 1 ? `1 ${noun}` : `${count} ${noun}s`;
  }

  private static readRewritten({
    git,
    lastReviewed,
    pins,
  }: ReviewRewrittenRoundReadOptions): Result<ReviewRoundRead, ReviewPreparationError> {
    const fetched = git.fetchOriginRefs([lastReviewed]);
    if (fetched.error !== undefined) {
      return {
        data: {
          round: ReviewRound.of({
            facts: {
              kind: ReviewRoundKind.Unformed,
              lastReviewed,
              unformed: `no interdiff, since git could not fetch it: ${fetched.error.message}`,
            },
            pins,
          }),
        },
      };
    }
    const formerBase = git.getMergeBase({ base: pins.originBase, head: lastReviewed });
    if (formerBase.error !== undefined) {
      return {
        error: new ReviewPreparationError({
          cause: formerBase.error,
          detail: `git could not find the merge base of ${lastReviewed} with ${pins.originBase}`,
        }),
      };
    }
    const interdiff = git.getInterdiff({
      after: { base: pins.mergeBase, head: pins.head },
      before: { base: formerBase.data, head: lastReviewed },
    });
    if (interdiff.error !== undefined) {
      return {
        error: new ReviewPreparationError({
          cause: interdiff.error,
          detail: `git could not form the interdiff of ${lastReviewed} and ${pins.head}`,
        }),
      };
    }
    if (!interdiff.data.paired) {
      return {
        data: {
          round: ReviewRound.of({
            facts: {
              kind: ReviewRoundKind.Unformed,
              lastReviewed,
              unformed: 'no interdiff, since range-diff left the two changes unpaired',
            },
            pins,
          }),
        },
      };
    }
    if (interdiff.data.paths.length === 0) {
      return { data: { rebasedSince: lastReviewed } };
    }
    return {
      data: {
        round: ReviewRound.of({
          facts: { kind: ReviewRoundKind.Rewritten, lastReviewed, paths: interdiff.data.paths },
          pins,
        }),
      },
    };
  }

  #lineOf(facts: ReviewRoundFacts): string {
    switch (facts.kind) {
      case ReviewRoundKind.First:
        return 'round: first review of the pull request';
      case ReviewRoundKind.FollowUp:
        return (
          `round: follow-up since ${shortShaOf(facts.lastReviewed)}, ` +
          `${ReviewRound.countOf(facts.commits, 'commit')} since`
        );
      case ReviewRoundKind.Rewritten:
        return (
          `round: rewritten since ${shortShaOf(facts.lastReviewed)}, reading the ` +
          `interdiff of ${ReviewRound.countOf(facts.paths.length, 'file')}`
        );
      case ReviewRoundKind.Unformed:
        return (
          `round: rewritten since ${shortShaOf(facts.lastReviewed)}, ` +
          `${facts.unformed}; ${ReviewUnformedRoundText}`
        );
    }
  }

  #promptTextOf(facts: ReviewRoundFacts): string {
    switch (facts.kind) {
      case ReviewRoundKind.First:
      case ReviewRoundKind.Unformed:
        return 'first';
      case ReviewRoundKind.FollowUp:
        return `follow-up since ${facts.lastReviewed}`;
      case ReviewRoundKind.Rewritten:
        return `rewritten since ${facts.lastReviewed}`;
    }
  }

  #rangeOf(facts: ReviewRoundFacts): string {
    switch (facts.kind) {
      case ReviewRoundKind.First:
      case ReviewRoundKind.Unformed:
        return this.#options.pins.range;
      case ReviewRoundKind.FollowUp:
        return `${facts.lastReviewed}...${this.#options.pins.head}`;
      case ReviewRoundKind.Rewritten:
        return `${this.#options.pins.range} -- ${facts.paths.map(shellQuote).join(' ')}`;
    }
  }

  #revisionRangeOf(facts: ReviewRoundFacts): RevisionRange {
    switch (facts.kind) {
      case ReviewRoundKind.First:
      case ReviewRoundKind.Rewritten:
      case ReviewRoundKind.Unformed:
        return { from: this.#options.pins.mergeBase, to: this.#options.pins.head };
      case ReviewRoundKind.FollowUp:
        return { from: facts.lastReviewed, to: this.#options.pins.head };
    }
  }

  public static of(options: ReviewRoundOptions): ReviewRound {
    return new ReviewRound(options);
  }

  public static read(
    options: ReviewRoundReadOptions,
  ): Result<ReviewRoundRead, ReviewPreparationError> {
    const lastReviewed = ReReviewStanding.latestReviewedCommitOf(options.reviews);
    if (lastReviewed === null) {
      return {
        data: {
          round: ReviewRound.of({ facts: { kind: ReviewRoundKind.First }, pins: options.pins }),
        },
      };
    }
    const since = options.github.getCommitsSince({
      ...options.coordinates,
      base: lastReviewed,
      head: options.pins.head,
    });
    if (since.error !== undefined) {
      return {
        error: new ReviewPreparationError({
          cause: since.error,
          detail: `GitHub could not compare ${lastReviewed} with ${options.pins.head}`,
        }),
      };
    }
    if (since.data.isRewritten) {
      return ReviewRound.readRewritten({ ...options, lastReviewed });
    }
    return {
      data: {
        round: ReviewRound.of({
          facts: {
            commits: since.data.commits.length,
            kind: ReviewRoundKind.FollowUp,
            lastReviewed,
          },
          pins: options.pins,
        }),
      },
    };
  }
}
