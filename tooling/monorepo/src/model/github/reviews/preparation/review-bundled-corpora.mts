import type {
  ReviewCorpora,
  ReviewCorpusPlanRequest,
  ReviewCorpusPlanStep,
  ReviewCorpusSelectedStep,
  ReviewPreparationStop,
  ReviewPreparedPlan,
  ReviewReaderCorpora,
  ReviewRulesFit,
} from './types.mts';
import type { ReviewCorpusExcess, ReviewCorpusPlan } from '../../../rules/index.mts';

import { ReviewCheckByCorpusKind, ReviewReader } from '../../../../config/review-selection.mts';
import { ReviewCorpusKind } from '../../../../config/rules.mts';
import { Lazy } from '../../../base/index.mts';
import { ReviewCorpusBundle, ReviewCorpusReading } from '../../../rules/index.mts';
import { UnifiedDiff } from '../../unified-diff.mts';

import { ReviewPreparationStopKind, ReviewReaderDirectories } from './constants.mts';

/**
 * Plans the focus corpora of a review's main and tests readers, and their rules corpora where the
 * review is prepared alone rather than in a run.
 *
 * Every plan is given the cut order of the diff sizes, so a plan refused at the reader ceiling
 * proposes a cut.
 */
export class ReviewBundledCorpora {
  readonly #corpora: ReviewCorpora;
  readonly #plans = new Lazy((): readonly ReviewPreparedPlan[] =>
    Object.values(ReviewReader).flatMap(reader =>
      Object.values(this.#corpora[reader]).flatMap(plan =>
        plan === null ? [] : [{ directory: ReviewReaderDirectories[reader], plan }],
      ),
    ),
  );
  readonly #excess = new Lazy(
    (): null | ReviewCorpusExcess =>
      this.#plans.value.flatMap(({ plan }) => (plan.excess === null ? [] : [plan.excess])).at(0) ??
      null,
  );

  private constructor(corpora: ReviewCorpora) {
    this.#corpora = corpora;
  }

  public get corpora(): ReviewCorpora {
    return this.#corpora;
  }

  public get excess(): null | ReviewCorpusExcess {
    return this.#excess.value;
  }

  public get plans(): readonly ReviewPreparedPlan[] {
    return this.#plans.value;
  }

  /**
   * The stop that ends the review's preparation on the first corpus past its ceiling, or `null`
   * where every planned corpus fits.
   */
  public get stop(): null | ReviewPreparationStop {
    return this.#excess.value === null ? null : ReviewBundledCorpora.stopOf(this.#excess.value);
  }

  private static corporaOf(
    step: ReviewCorpusSelectedStep,
    rulesFor: (reader: ReviewReader) => null | ReviewCorpusPlan,
  ): ReviewCorpora {
    const readerCorpora = (reader: ReviewReader): ReviewReaderCorpora => ({
      [ReviewCorpusKind.Focus]: ReviewBundledCorpora.planOf(step, {
        corpus: ReviewCorpusKind.Focus,
        reader,
      }),
      [ReviewCorpusKind.Rules]: rulesFor(reader),
    });
    return {
      [ReviewReader.Main]: readerCorpora(ReviewReader.Main),
      [ReviewReader.Tests]: readerCorpora(ReviewReader.Tests),
    };
  }

  private static plannedFrom(
    step: ReviewCorpusPlanStep,
    request: ReviewCorpusPlanRequest,
    { readerLimit, reading }: ReviewCorpusReading,
  ): ReviewCorpusPlan {
    const diff = step.classified.diffForCorpus(request);
    const unified = UnifiedDiff.of(diff);
    return ReviewCorpusBundle.of({
      addedText: unified.addedText,
      entries: step.entries,
      reading,
      selection: step.selection.selection,
    }).planFor(request.corpus, {
      cutOrder: step.classified.diffSizes.cutOrder,
      diffBytes: Buffer.byteLength(diff),
      diffs: unified.bytesByPath,
      readerLimit,
      root: step.libraryRoot,
    });
  }

  private static planOf(
    step: ReviewCorpusPlanStep,
    request: ReviewCorpusPlanRequest,
  ): null | ReviewCorpusPlan {
    if (!step.checks[ReviewCheckByCorpusKind[request.corpus]].run) {
      return null;
    }
    const reading = ReviewCorpusReading.classified({
      ...request,
      classifications: step.classified.classifications,
      range: undefined,
    });
    if (reading.error !== undefined) {
      return null;
    }
    return ReviewBundledCorpora.plannedFrom(step, request, reading.data);
  }

  /**
   * Plans only the focus corpora of a selected review, leaving both of its rules corpora unplanned.
   */
  public static focusOf(step: ReviewCorpusSelectedStep): ReviewBundledCorpora {
    return new ReviewBundledCorpora(ReviewBundledCorpora.corporaOf(step, () => null));
  }

  /**
   * Resolves, for the main reader's rules plan, the question whether a given cut of paths fits the
   * reader ceiling. The result is `null` where the rules check does not run or the main reader has
   * no file to read, and otherwise the {@link ReviewRulesFit} that answers the question.
   *
   * The question covers the main reader alone, never the joined plan of a run. Neither case is a
   * failure, so the method returns no error.
   */
  public static mainRulesFit(step: ReviewCorpusPlanStep): null | ReviewRulesFit {
    const request = { corpus: ReviewCorpusKind.Rules, reader: ReviewReader.Main } as const;
    if (!step.checks[ReviewCheckByCorpusKind[request.corpus]].run) {
      return null;
    }
    const reading = ReviewCorpusReading.classified({
      ...request,
      classifications: step.classified.classifications,
      range: undefined,
    });
    if (reading.error !== undefined) {
      return null;
    }
    const plan = ReviewBundledCorpora.plannedFrom(step, request, reading.data);
    return cutPaths => plan.fitsWithout(cutPaths);
  }

  public static of(step: ReviewCorpusSelectedStep): ReviewBundledCorpora {
    return new ReviewBundledCorpora(
      ReviewBundledCorpora.corporaOf(step, reader =>
        ReviewBundledCorpora.planOf(step, { corpus: ReviewCorpusKind.Rules, reader }),
      ),
    );
  }

  /**
   * Builds the stop that ends a review's or a run's preparation on a corpus past its ceiling.
   */
  public static stopOf({ line, route }: ReviewCorpusExcess): ReviewPreparationStop {
    return { kind: ReviewPreparationStopKind.CorpusExcess, line: `stop: ${line} ${route}` };
  }
}
