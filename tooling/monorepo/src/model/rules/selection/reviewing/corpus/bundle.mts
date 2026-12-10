import type { ILibraryRule } from '../../../types.mts';
import type {
  ReviewCorpusBundleSource,
  ReviewCorpusEntry,
  ReviewCorpusPlanOptions,
  ReviewCorpusPlanSource,
} from '../types.mts';

import { ReviewCorpusKind } from '../../../../../config/rules.mts';
import { Lazy } from '../../../../base/index.mts';
import { ReviewCheck } from '../../../../github/reviews/classifications/index.mts';
import { GroundedRules } from '../../grounded.mts';
import { governedPathsFor, reviewLensesFor, reviewRulesFor } from '../review.mts';

import { ReviewCorpusPlan } from './plan.mts';

/**
 * Selects the rules, the review lenses and the grounded rules of the library that attach to one
 * reading of a review, and plans each of those corpora for its readers.
 */
export class ReviewCorpusBundle {
  readonly #source: ReviewCorpusBundleSource;
  readonly #lenses = new Lazy((): ReviewCorpusEntry[] =>
    reviewLensesFor(this.#source.entries, this.#source.reading, this.#source).map(rule => ({
      body: rule.raw,
      paths: [],
      rule,
    })),
  );
  readonly #grounded = new Lazy(
    (): readonly ILibraryRule[] =>
      GroundedRules.of({
        lenses: this.#lenses.value.map(({ rule }) => rule),
        selection: this.#source.selection,
      }).rules,
  );
  readonly #lensBytes = new Lazy((): number =>
    this.#lenses.value.reduce((total, { body }) => total + Buffer.byteLength(body), 0),
  );
  readonly #rules = new Lazy((): ReviewCorpusEntry[] =>
    reviewRulesFor(this.#source.entries, this.#source.reading, this.#source).map(rule => ({
      body: rule.body,
      paths: governedPathsFor(rule, this.#source.reading, ReviewCheck.Rules),
      rule,
    })),
  );

  private constructor(source: ReviewCorpusBundleSource) {
    this.#source = source;
  }

  /**
   * The rules the selected lenses name in `grounded-in`, each once, kept only where the selection
   * loads it.
   */
  public get grounded(): readonly ILibraryRule[] {
    return this.#grounded.value;
  }

  /**
   * The review lenses that attach to the reading, in tree order, each handed over as the whole file
   * with its frontmatter.
   *
   * A lens's `sources` list is the half of the file that says what to go and read, so stripping the
   * frontmatter would leave the reviewer the prose without the reading. A lens with no `paths` is
   * skipped rather than always on: Claude Code attaches a rule with no `paths` at launch, but
   * nothing attaches a lens, so the same spelling would charge every review for it.
   */
  public get lenses(): ReviewCorpusEntry[] {
    return this.#lenses.value;
  }

  /**
   * The rules that attach to the reading, in tree order, each with its frontmatter and parity
   * comments stripped.
   */
  public get rules(): ReviewCorpusEntry[] {
    return this.#rules.value;
  }

  #planSourceOf(
    corpus: ReviewCorpusKind,
    { cutOrder, diffBytes, diffs, readerLimit, root }: ReviewCorpusPlanOptions,
  ): ReviewCorpusPlanSource {
    switch (corpus) {
      case ReviewCorpusKind.Focus:
        return { corpus, diffBytes, entries: this.lenses, reader: this.#source.reading.reader };
      case ReviewCorpusKind.Grounded:
        return {
          corpus,
          entries: this.grounded.map(rule => ({ body: rule.body, paths: [], rule })),
          reader: this.#source.reading.reader,
        };
      case ReviewCorpusKind.Rules:
        return {
          corpus,
          cutOrder,
          diffBytes,
          diffs,
          entries: this.rules,
          grounded: () => this.grounded,
          lensBytes: this.#lensBytes.value,
          reader: this.#source.reading.reader,
          readerLimit,
          root,
        };
    }
  }

  public static of(source: ReviewCorpusBundleSource): ReviewCorpusBundle {
    return new ReviewCorpusBundle(source);
  }

  /**
   * Plans one corpus of the bundle for the readers of the review.
   */
  public planFor(corpus: ReviewCorpusKind, options: ReviewCorpusPlanOptions): ReviewCorpusPlan {
    return ReviewCorpusPlan.of(this.#planSourceOf(corpus, options));
  }
}
