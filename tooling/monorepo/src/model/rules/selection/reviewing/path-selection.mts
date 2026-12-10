import type {
  IReviewPathSelection,
  ReviewCorpusEntry,
  ReviewPathSelectionSource,
} from './types.mts';

import { ReviewReader } from '../../../../config/review-selection.mts';
import { Lazy } from '../../../base/index.mts';

import { ReviewCorpusBundle } from './corpus/bundle.mts';

const uniqueByPath = (entries: readonly ReviewCorpusEntry[]): readonly ReviewCorpusEntry[] => [
  ...new Map(entries.map(entry => [entry.rule.path, entry] as const)).values(),
];

/**
 * Resolves the review lenses and the rules a review's classified paths select, across every reader
 * that reviews at least one of them, and how many of those rules are not loaded on read.
 */
export class ReviewPathSelection implements IReviewPathSelection {
  readonly #source: ReviewPathSelectionSource;
  readonly #bundles = new Lazy((): readonly ReviewCorpusBundle[] =>
    Object.values(ReviewReader).flatMap(reader =>
      this.#source.classified.pathsFor(reader).length === 0
        ? []
        : [
            ReviewCorpusBundle.of({
              entries: this.#source.entries,
              reading: { paths: this.#source.classified.reviewedPaths, reader },
            }),
          ],
    ),
  );
  readonly #lenses = new Lazy((): readonly ReviewCorpusEntry[] =>
    uniqueByPath(this.#bundles.value.flatMap(({ lenses }) => lenses)),
  );
  readonly #rules = new Lazy((): readonly ReviewCorpusEntry[] =>
    uniqueByPath(this.#bundles.value.flatMap(({ rules }) => rules)),
  );

  private constructor(source: ReviewPathSelectionSource) {
    this.#source = source;
  }

  public get lenses(): readonly ReviewCorpusEntry[] {
    return this.#lenses.value;
  }

  public get notLoadedOnReadCount(): number {
    return this.rules.filter(({ rule }) => !rule.loadsOnRead).length;
  }

  public get rules(): readonly ReviewCorpusEntry[] {
    return this.#rules.value;
  }

  public static of(source: ReviewPathSelectionSource): ReviewPathSelection {
    return new ReviewPathSelection(source);
  }
}
