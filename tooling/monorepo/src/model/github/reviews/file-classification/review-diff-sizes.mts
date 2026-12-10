import { dirname } from 'node:path';

import type {
  CutProposalForOptions,
  IReviewDiffSizes,
  ReviewCutContext,
  ReviewCutProposal,
  ReviewCutWalk,
  ReviewDiffSize,
  ReviewDiffSizesSource,
} from './types/index.mts';

import {
  ReviewCutMainDirectoryCount,
  ReviewCutSmallChangeLines,
  ReviewCutTier,
  ReviewCutTiers,
  ReviewLargestDiffCount,
} from '../../../../config/review-cut.mts';
import { ReviewReader } from '../../../../config/review-selection.mts';
import { ReviewCorpusBudgets } from '../../../../config/rules.mts';
import { Lazy } from '../../../base/index.mts';
import { ruleMatcher } from '../../../rules/matcher.mts';

import { ChangedLinePattern, HunkStartPattern } from './constants.mts';

const isAssetPath = ruleMatcher(ReviewCutTiers[ReviewCutTier.Asset].paths);

const isManifestPath = ruleMatcher(ReviewCutTiers[ReviewCutTier.Manifest].paths);

const isTestSupportPath = ruleMatcher(ReviewCutTiers[ReviewCutTier.TestSupport].paths);

const CutTierTests: Record<ReviewCutTier, (context: ReviewCutContext) => boolean> = {
  [ReviewCutTier.Asset]: ({ size }) => isAssetPath(size.path),
  [ReviewCutTier.Manifest]: ({ size }) => isManifestPath(size.path),
  [ReviewCutTier.Prose]: ({ size }) => size.prose,
  [ReviewCutTier.Rest]: () => true,
  [ReviewCutTier.SmallChange]: ({ mainDirectories, size }) =>
    size.changedLines <= ReviewCutSmallChangeLines && !mainDirectories.has(dirname(size.path)),
  [ReviewCutTier.TestSupport]: ({ size }) => isTestSupportPath(size.path),
};

const NoReaderBytes: Readonly<Record<ReviewReader, number>> = Object.freeze({
  [ReviewReader.Main]: 0,
  [ReviewReader.Tests]: 0,
});

const changedLineCountOf = (text: string): number =>
  Array.from(text.split(HunkStartPattern).slice(1).join('').matchAll(ChangedLinePattern)).length;

const rankOf = (context: ReviewCutContext): number =>
  Math.min(
    ...Object.values(ReviewCutTier).flatMap(tier =>
      CutTierTests[tier](context) ? [ReviewCutTiers[tier].rank] : [],
    ),
  );

/**
 * Owns the per-path diff sizes of a review, and the cut of its lowest-risk paths that fits each
 * reader's diff to the diff ceiling.
 *
 * Where a cut proposal is given a `fits` test, it also cuts the fewest further main-reader paths,
 * in cut order, for which the test holds. Where no such cut fits, the proposal holds the
 * byte-target cut alone, marked as not fitting. That test is separate from the byte target
 * `fitBytes` sets.
 */
export class ReviewDiffSizes implements IReviewDiffSizes {
  readonly #sizes: readonly ReviewDiffSize[];
  readonly #cutOrder = new Lazy((): readonly ReviewDiffSize[] => {
    const clusters = Array.from(
      Map.groupBy(this.#sizes, ({ path }) => dirname(path)),
      ([directory, members]) => ({
        bytes: members.reduce((total, { bytes }) => total + bytes, 0),
        directory,
        members,
      }),
    );
    const mainDirectories = new Set(
      clusters
        .toSorted((earlier, later) => later.bytes - earlier.bytes)
        .slice(0, ReviewCutMainDirectoryCount)
        .map(({ directory }) => directory),
    );
    return clusters
      .flatMap(({ bytes, members }) =>
        members.map(size => ({
          clusterBytes: bytes,
          rank: rankOf({ mainDirectories, size }),
          size,
        })),
      )
      .toSorted(
        (earlier, later) =>
          earlier.rank - later.rank ||
          earlier.clusterBytes - later.clusterBytes ||
          earlier.size.bytes - later.size.bytes ||
          earlier.size.path.localeCompare(later.size.path),
      )
      .map(({ size }) => size);
  });
  readonly #readerBytes = new Lazy(
    (): Readonly<Record<ReviewReader, number>> =>
      this.#sizes.reduce(
        (totals, { bytes, reader }) => ({ ...totals, [reader]: totals[reader] + bytes }),
        NoReaderBytes,
      ),
  );
  readonly #summaryLines = new Lazy((): readonly string[] => {
    const largest = this.#sizes
      .toSorted((earlier, later) => later.bytes - earlier.bytes)
      .slice(0, ReviewLargestDiffCount);
    if (largest.length === 0) {
      return [];
    }
    return [
      `largest diffs: ${largest.map(({ bytes, path }) => `${path} (${bytes} bytes)`).join(', ')}`,
    ];
  });

  private constructor(sizes: readonly ReviewDiffSize[]) {
    this.#sizes = sizes;
  }

  public get cutOrder(): readonly string[] {
    return this.#cutOrder.value.map(({ path }) => path);
  }

  public get summaryLines(): readonly string[] {
    return this.#summaryLines.value;
  }

  public static of(sizes: readonly ReviewDiffSize[]): ReviewDiffSizes {
    return new ReviewDiffSizes(sizes);
  }

  public static ofDiff({ diff, paths }: ReviewDiffSizesSource): ReviewDiffSizes {
    return new ReviewDiffSizes(
      paths.map(entry => {
        const text = diff.textFor([entry.path]);
        return {
          ...entry,
          bytes: Buffer.byteLength(text),
          changedLines: changedLineCountOf(text),
        };
      }),
    );
  }

  public cutProposalFor({ fitBytes, fits }: CutProposalForOptions = {}): ReviewCutProposal {
    const target = Math.min(
      ReviewCorpusBudgets.maxDiffBytes,
      fitBytes ?? ReviewCorpusBudgets.maxDiffBytes,
    );
    const walked = this.#cutOrder.value.reduce<ReviewCutWalk>(
      (walk, { bytes, path, reader }) =>
        walk.remaining[reader] > target
          ? {
              bytesCut: walk.bytesCut + bytes,
              paths: [...walk.paths, path],
              remaining: { ...walk.remaining, [reader]: walk.remaining[reader] - bytes },
            }
          : walk,
      { bytesCut: 0, paths: [], remaining: this.#readerBytes.value },
    );
    if (fits === undefined) {
      return {
        bytesCut: walked.bytesCut,
        bytesLeft: Math.max(...Object.values(walked.remaining)),
        paths: walked.paths,
      };
    }
    const alreadyCut = new Set(walked.paths);
    const further = this.#cutOrder.value.flatMap(size => {
      switch (size.reader) {
        case ReviewReader.Main:
          return alreadyCut.has(size.path) ? [] : [size];
        case ReviewReader.Tests:
          return [];
      }
    });
    const furtherCount = [...Array(further.length + 1).keys()].find(count =>
      fits([...walked.paths, ...further.slice(0, count).map(({ path }) => path)]),
    );
    if (furtherCount === undefined) {
      return {
        bytesCut: walked.bytesCut,
        bytesLeft: Math.max(...Object.values(walked.remaining)),
        paths: walked.paths,
        readerFits: false,
      };
    }
    const { bytesCut, paths, remaining } = further.slice(0, furtherCount).reduce<ReviewCutWalk>(
      (walk, { bytes, path, reader }) => ({
        bytesCut: walk.bytesCut + bytes,
        paths: [...walk.paths, path],
        remaining: { ...walk.remaining, [reader]: walk.remaining[reader] - bytes },
      }),
      walked,
    );
    return {
      bytesCut,
      bytesLeft: Math.max(...Object.values(remaining)),
      paths,
      readerFits: true,
    };
  }
}
