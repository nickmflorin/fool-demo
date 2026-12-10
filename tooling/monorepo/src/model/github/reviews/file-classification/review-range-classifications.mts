import type { Result } from '@tooling/lib/errors';

import type { ReviewDiffSizes } from './review-diff-sizes.mts';
import type {
  ClassificationFile,
  IReviewRangeClassifications,
  ReviewCorpusDiffRequest,
  ReviewFileClassificationsSource,
} from './types/index.mts';
import type { ReviewCheck } from '../classifications/index.mts';

import { ReviewCheckByCorpusKind, ReviewReader } from '../../../../config/review-selection.mts';
import { Lazy } from '../../../base/index.mts';
import { UnifiedDiff } from '../../unified-diff.mts';
import { ReviewChecks } from '../classifications/index.mts';

import { CheckTestFileNames, ClassificationFileName } from './constants.mts';
import { ReviewChangedFiles } from './review-changed-files.mts';
import { ReviewFileClassifications } from './review-file-classifications.mts';
import { ReviewFileClassifier } from './review-file-classifier.mts';

const linesText = (lines: readonly string[]): string => lines.map(line => `${line}\n`).join('');

/**
 * Owns the classifications of the files a revision range changed, beside the range's diff and
 * the size of each read path's share of it, which {@link ReviewFileClassifications.diffSizesOf}
 * computes.
 */
export class ReviewRangeClassifications implements IReviewRangeClassifications {
  readonly #classifications: ReviewFileClassifications;
  readonly #classificationFiles = new Lazy((): ClassificationFile[] => [
    {
      name: ClassificationFileName.Classification,
      text: `${JSON.stringify(this.#classifications, null, 2)}\n`,
    },
    {
      name: ClassificationFileName.MainReview,
      text: linesText(this.#classifications.pathsFor(ReviewReader.Main)),
    },
    { name: ClassificationFileName.Diff, text: this.diffFor(ReviewReader.Main) },
    { name: ClassificationFileName.LeftOut, text: linesText(this.#classifications.leftOutLines) },
    { name: ClassificationFileName.Summary, text: linesText(this.#classifications.summaryLines) },
    ...ReviewChecks.flatMap(check => [
      {
        name: CheckTestFileNames[check].files,
        text: linesText(this.#classifications.testPathsFor(check)),
      },
      { name: CheckTestFileNames[check].diff, text: this.testDiffFor(check) },
    ]),
  ]);
  readonly #diff: UnifiedDiff;
  readonly #diffSizes = new Lazy(
    (): ReviewDiffSizes => this.#classifications.diffSizesOf(this.#diff),
  );

  private constructor(classifications: ReviewFileClassifications, diff: UnifiedDiff) {
    this.#classifications = classifications;
    this.#diff = diff;
  }

  public get classificationFiles(): ClassificationFile[] {
    return this.#classificationFiles.value;
  }

  public get classifications(): ReviewFileClassifications {
    return this.#classifications;
  }

  public get diffSizes(): ReviewDiffSizes {
    return this.#diffSizes.value;
  }

  public static between({
    git,
    range,
    ...classifying
  }: ReviewFileClassificationsSource): Result<ReviewRangeClassifications, Error> {
    const changed = ReviewChangedFiles.of({ git }).between(range);
    if (changed.error !== undefined) {
      return changed;
    }
    const classifier = ReviewFileClassifier.of(classifying);
    return {
      data: new ReviewRangeClassifications(
        ReviewFileClassifications.of({
          checks: classifying.checks,
          files: classifier.classify(changed.data.files),
        }),
        UnifiedDiff.of(changed.data.diff),
      ),
    };
  }

  public diffFor(reader: ReviewReader): string {
    return this.#diff.textFor(this.#classifications.pathsFor(reader));
  }

  public diffForCorpus({ corpus, reader }: ReviewCorpusDiffRequest): string {
    switch (reader) {
      case ReviewReader.Main:
        return this.diffFor(reader);
      case ReviewReader.Tests:
        return this.testDiffFor(ReviewCheckByCorpusKind[corpus]);
    }
  }

  public testDiffFor(check: ReviewCheck): string {
    return this.#diff.textFor(this.#classifications.testPathsFor(check));
  }
}
