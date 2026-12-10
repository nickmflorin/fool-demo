import type {
  ReviewCorpusDiffFit,
  ReviewCorpusFittingDiffOptions,
  ReviewCorpusRulesSource,
} from '../types.mts';

import { Lazy } from '../../../../base/index.mts';

import { ReviewCorpusLayout } from './layout.mts';

/**
 * Searches a rules plan's cut order for the shortest prefix of files whose removal brings the plan
 * within its reader ceiling, and words the refusal that reports the result.
 */
export class ReviewCorpusCutSearch {
  readonly #options: ReviewCorpusFittingDiffOptions;
  readonly #fittingBytes = new Lazy((): null | number => {
    const count = Array.from(
      { length: this.#options.cutOrder.length },
      (_, index) => index + 1,
    ).find(candidate => this.fits(candidate));
    return count === undefined
      ? null
      : this.cutSourceOf(this.#options.cutOrder.slice(0, count)).diffBytes;
  });

  private constructor(options: ReviewCorpusFittingDiffOptions) {
    this.#options = options;
  }

  /**
   * The bytes of diff left once the shortest cut-order prefix that fits is removed, or null where
   * removing every file of the cut order still leaves the plan past its ceiling.
   */
  public get fittingBytes(): null | number {
    return this.#fittingBytes.value;
  }

  private cutSourceOf(paths: readonly string[]): ReviewCorpusRulesSource {
    const { source } = this.#options;
    const cut = new Set(paths);
    return {
      ...source,
      diffBytes: source.diffBytes - ReviewCorpusLayout.diffBytesOf(source.diffs, cut),
      diffs: new Map([...source.diffs].filter(([path]) => !cut.has(path))),
      entries: source.entries.flatMap(entry => {
        const kept = entry.paths.filter(path => !cut.has(path));
        return kept.length === 0 && !entry.rule.isAlwaysOn ? [] : [{ ...entry, paths: kept }];
      }),
    };
  }

  private fits(count: number): boolean {
    return this.fitsWithout(this.#options.cutOrder.slice(0, count));
  }

  public static of(options: ReviewCorpusFittingDiffOptions): ReviewCorpusCutSearch {
    return new ReviewCorpusCutSearch(options);
  }

  /**
   * Words the sentence a reader-count refusal ends on: the diff left after the shortest cut that
   * fits, that no cut fits, or that none is proposed where no cut order was given, and nothing
   * where there is no diff to fit.
   */
  public static sentenceOf(diff: ReviewCorpusDiffFit | undefined): string {
    if (diff === undefined) {
      return '';
    }
    if (!diff.hasCutOrder) {
      return ' A cut is not proposed: no cut order was given.';
    }
    const fitting = diff.fittingBytes();
    if (fitting === null) {
      return ' No cut fits: the rules alone need more readers than that.';
    }
    return ` Cutting in the cut order to ${fitting} bytes of diff fits; ${diff.bytes} now.`;
  }

  /**
   * Checks whether the layout over the source with exactly the given paths cut needs no more
   * readers than the limit.
   */
  public fitsWithout(paths: readonly string[]): boolean {
    const source = this.cutSourceOf(paths);
    const layout = ReviewCorpusLayout.of({ source, splits: [] });
    return source.diffBytes <= layout.diffCeiling && layout.readers.length <= this.#options.limit;
  }
}
