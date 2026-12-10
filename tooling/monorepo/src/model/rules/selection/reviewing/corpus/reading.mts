import type { Result } from '@tooling/lib/errors';

import type {
  IReviewFileClassifications,
  UnclassifiedPathsError,
} from '../../../../github/reviews/file-classification/index.mts';
import type { ReviewReading } from '../review.mts';
import type { ReviewCorpusClassifiedReadingSource } from '../types.mts';

import { ReviewCheckByCorpusKind, ReviewReader } from '../../../../../config/review-selection.mts';
import { ReviewCorpusBudgets } from '../../../../../config/rules.mts';
import { ReviewCorpusEmptyReaderError, ReviewCorpusNoPathsError } from '../errors.mts';
import { listedAsProduction, reviewedAsProduction } from '../review.mts';

/**
 * Resolves the reading one reader of a review takes, and the most readers a rules plan written for
 * that reading may list.
 */
export class ReviewCorpusReading {
  readonly #readerLimit: number;
  readonly #reading: ReviewReading;

  private constructor(reading: ReviewReading, readerLimit: number) {
    this.#reading = reading;
    this.#readerLimit = readerLimit;
  }

  /**
   * The most readers a rules plan written for the reading may list.
   */
  public get readerLimit(): number {
    return this.#readerLimit;
  }

  public get reading(): ReviewReading {
    return this.#reading;
  }

  static #pathsReadBy(
    classifications: IReviewFileClassifications,
    { corpus, reader }: Pick<ReviewCorpusClassifiedReadingSource, 'corpus' | 'reader'>,
  ): readonly string[] {
    switch (reader) {
      case ReviewReader.Main:
        return classifications.pathsFor(reader);
      case ReviewReader.Tests:
        return classifications.testPathsFor(ReviewCheckByCorpusKind[corpus]);
    }
  }

  static #readOf(
    classifications: IReviewFileClassifications,
    { corpus, reader }: Pick<ReviewCorpusClassifiedReadingSource, 'corpus' | 'reader'>,
  ): Result<ReviewCorpusReading, ReviewCorpusEmptyReaderError> {
    if (ReviewCorpusReading.#pathsReadBy(classifications, { corpus, reader }).length === 0) {
      return {
        error: new ReviewCorpusEmptyReaderError({ check: ReviewCheckByCorpusKind[corpus], reader }),
      };
    }
    return {
      data: new ReviewCorpusReading(
        { paths: classifications.reviewedPaths, reader },
        classifications.readerLimitFor(reader),
      ),
    };
  }

  /**
   * Resolves one reader's reading from a review's file classification, narrowed to `range` where
   * one is given, under the reader limit the classification sets for that reader.
   *
   * @returns {Result<ReviewCorpusReading, ReviewCorpusEmptyReaderError | UnclassifiedPathsError>}
   *   The reading, or the error naming a reader the classification gives no file to read for the
   *   corpus, or a range path the classification does not hold.
   */
  public static classified({
    classifications,
    range,
    ...scope
  }: ReviewCorpusClassifiedReadingSource): Result<
    ReviewCorpusReading,
    ReviewCorpusEmptyReaderError | UnclassifiedPathsError
  > {
    if (range === undefined) {
      return ReviewCorpusReading.#readOf(classifications, scope);
    }
    const narrowed = classifications.narrowedTo(range);
    if (narrowed.error !== undefined) {
      return { error: narrowed.error };
    }
    return ReviewCorpusReading.#readOf(narrowed.data, scope);
  }

  /**
   * Resolves the main reader's reading of the paths a changed-file listing names, each read as a
   * production file, under the default reader limit.
   *
   * @returns {Result<ReviewCorpusReading, ReviewCorpusNoPathsError>}
   *   The reading, or the error where the listing names no path.
   */
  public static listed(
    lines: readonly string[],
  ): Result<ReviewCorpusReading, ReviewCorpusNoPathsError> {
    const paths = listedAsProduction(lines);
    if (paths === null) {
      return { error: new ReviewCorpusNoPathsError({}) };
    }
    return {
      data: new ReviewCorpusReading(
        { paths, reader: ReviewReader.Main },
        ReviewCorpusBudgets.maxReaders,
      ),
    };
  }

  /**
   * Resolves the main reader's reading of a list of paths, each read as a production file, under
   * the default reader limit.
   */
  public static ofProduction(paths: readonly string[]): ReviewCorpusReading {
    return new ReviewCorpusReading(
      { paths: reviewedAsProduction(paths), reader: ReviewReader.Main },
      ReviewCorpusBudgets.maxReaders,
    );
  }
}
