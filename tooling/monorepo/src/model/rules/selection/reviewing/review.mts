import type { ReviewCheckByCorpusKind } from '../../../../config/review-selection.mts';
import type { ReviewCorpusKind } from '../../../../config/rules.mts';
import type { ReviewSelection } from '../../../github/reviews/classifications/index.mts';
import type { ILibraryRule } from '../../types.mts';

import { ReviewReader } from '../../../../config/review-selection.mts';
import { ReviewedFileKind, RuleReviewer } from '../../../../config/rules.mts';
import { ReviewCheck } from '../../../github/reviews/classifications/index.mts';

/**
 * Defines what {@link reviewRulesFor} applies beyond the changed paths.
 */
export interface ReviewRulesOptions {
  /**
   * The tag selection a rule must load under to be kept, or absent to keep rules by path alone.
   */
  readonly selection?: Pick<ReviewSelection, 'loads'>;
}

/**
 * Defines what {@link reviewLensesFor} applies beyond the changed paths.
 */
export interface ReviewLensesOptions extends ReviewRulesOptions {
  /**
   * The lines a diff adds to each file, keyed by repository-relative path, or absent to keep lenses
   * by path alone.
   */
  readonly addedText?: ReadonlyMap<string, string>;
}

/**
 * Defines the changed paths a review reads, sorted by how each file is read.
 */
export interface ReviewedPaths {
  /**
   * The test files the lenses read.
   */
  readonly lensesTests: readonly string[];
  /**
   * The code files, which every check that runs reads.
   */
  readonly production: readonly string[];
  /**
   * The test files the rules check reads.
   */
  readonly rulesTests: readonly string[];
}

/**
 * Defines one reader of a review and the changed paths the review reads.
 */
export interface ReviewReading {
  readonly paths: ReviewedPaths;
  readonly reader: ReviewReader;
}

export type ReviewedCorpus = (typeof ReviewCheckByCorpusKind)[ReviewCorpusKind];

interface ReaderRulesOfOptions {
  readonly corpus: ReviewedCorpus;
  readonly isSelected: (rule: ILibraryRule, selecting: readonly string[]) => boolean;
}

interface ReaderScope {
  readonly admits: (rule: ILibraryRule) => boolean;
  readonly pathsByKind: (
    paths: ReviewedPaths,
    corpus: ReviewedCorpus,
  ) => Readonly<Record<ReviewedFileKind, readonly string[]>>;
  readonly reads: (paths: ReviewedPaths, corpus: ReviewedCorpus) => boolean;
}

const TestPathsOf: Record<ReviewedCorpus, (paths: ReviewedPaths) => readonly string[]> = {
  [ReviewCheck.Lenses]: ({ lensesTests }) => lensesTests,
  [ReviewCheck.Rules]: ({ rulesTests }) => rulesTests,
};

const ReaderScopes: Record<ReviewReader, ReaderScope> = {
  [ReviewReader.Main]: {
    admits: rule => rule.reviewedOn.includes(ReviewedFileKind.Production),
    pathsByKind: ({ production }) => ({
      [ReviewedFileKind.Production]: production,
      [ReviewedFileKind.Tests]: [],
    }),
    reads: () => true,
  },
  [ReviewReader.Tests]: {
    admits: rule => rule.isAlwaysLoadedInReview || rule.reviewedOn.includes(ReviewedFileKind.Tests),
    pathsByKind: (paths, corpus) => ({
      [ReviewedFileKind.Production]: [],
      [ReviewedFileKind.Tests]: TestPathsOf[corpus](paths),
    }),
    reads: (paths, corpus) => TestPathsOf[corpus](paths).length > 0,
  },
};

/**
 * Sorts every changed path as a production file, which the main review alone reads.
 */
export const reviewedAsProduction = (paths: readonly string[]): ReviewedPaths => ({
  lensesTests: [],
  production: paths,
  rulesTests: [],
});

/**
 * Reads the lines of a changed-file list as production files, one path a line with blank lines
 * dropped, or null where the list names no path.
 */
export const listedAsProduction = (lines: readonly string[]): null | ReviewedPaths => {
  const paths = lines.flatMap(line => {
    const path = line.trim();
    return path === '' ? [] : [path];
  });
  return paths.length === 0 ? null : reviewedAsProduction(paths);
};

const governedPathsOf = (rule: ILibraryRule, selecting: readonly string[]): readonly string[] =>
  rule.isAlwaysOn ? selecting : selecting.filter(path => rule.matches(path));

/**
 * Selects the changed paths a rule governs for one reader of a review, among the file kinds the
 * rule is reviewed on: every such path for a rule that is always on, and otherwise only the paths
 * the rule matches.
 *
 * @param {ILibraryRule} rule The rule whose governed paths are selected.
 * @param {ReviewReading} reading The reader and the changed paths it reads.
 * @param {ReviewedCorpus} corpus
 *   The corpus the rule is selected for, which names the test files the tests reader reads.
 *
 * @returns {readonly string[]} The changed paths the rule governs.
 */
export const governedPathsFor = (
  rule: ILibraryRule,
  { paths, reader }: ReviewReading,
  corpus: ReviewedCorpus,
): readonly string[] => {
  const byKind = ReaderScopes[reader].pathsByKind(paths, corpus);
  return governedPathsOf(
    rule,
    rule.reviewedOn.flatMap(kind => byKind[kind]),
  );
};

const readerRulesOf = (
  entries: readonly ILibraryRule[],
  { paths, reader }: ReviewReading,
  { corpus, isSelected }: ReaderRulesOfOptions,
): ILibraryRule[] => {
  const scope = ReaderScopes[reader];
  if (!scope.reads(paths, corpus)) {
    return [];
  }
  const byKind = scope.pathsByKind(paths, corpus);
  return entries.filter(
    rule =>
      rule.isReviewedBy(RuleReviewer.Claude) &&
      scope.admits(rule) &&
      isSelected(
        rule,
        rule.reviewedOn.flatMap(kind => byKind[kind]),
      ),
  );
};

/**
 * Selects the rules one reader of a review reads: those that are not lenses, that Claude reviews
 * and the reader takes, that are always on or govern a changed path of the file kinds they are
 * reviewed on, and that the tag selection loads where one is given.
 */
export const reviewRulesFor = (
  entries: readonly ILibraryRule[],
  reading: ReviewReading,
  { selection }: ReviewRulesOptions = {},
): ILibraryRule[] =>
  readerRulesOf(entries, reading, {
    corpus: ReviewCheck.Rules,
    isSelected: (rule, selecting) =>
      !rule.isReviewLens &&
      (rule.isAlwaysOn || rule.matchesAny(selecting)) &&
      (selection === undefined || rule.isLoadedBy(selection)),
  });

/**
 * Selects the review lenses one reader of a review reads: those the reader takes, that match a path
 * of the file kinds they are reviewed on, and that the tag selection loads where one is given.
 *
 * Where the added lines are given, a lens with content patterns is kept only if one of them matches
 * the lines added to a file its paths match, or that file has no entry among them.
 */
export const reviewLensesFor = (
  entries: readonly ILibraryRule[],
  reading: ReviewReading,
  { addedText, selection }: ReviewLensesOptions = {},
): ILibraryRule[] =>
  readerRulesOf(entries, reading, {
    corpus: ReviewCheck.Lenses,
    isSelected: (rule, selecting) =>
      rule.isReviewLens &&
      rule.matchesAny(selecting) &&
      (selection === undefined || rule.isLoadedBy(selection)) &&
      (addedText === undefined ||
        rule.frontMatter.contentPatterns.length === 0 ||
        selecting.some(path => {
          const text = addedText.get(path);
          return (
            rule.matchesAny([path]) &&
            (text === undefined ||
              rule.frontMatter.contentPatterns.some(pattern => text.search(pattern) !== -1))
          );
        })),
  });
