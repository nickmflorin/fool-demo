import type {
  ResolvedReviewChecks,
  ReviewConfig,
} from '../model/github/reviews/classifications/types.mts';

import { PullRequestFileStatus } from '../model/github/pull-requests/constants.mts';
import {
  CorrectnessEffort,
  LensesMode,
  ReviewCheck,
  ReviewedFileContent,
  ReviewParallelMode,
  TestScope,
} from '../model/github/reviews/classifications/constants.mts';
import { ChangedFileStatus } from '../model/github/reviews/file-classification/constants.mts';

import { RuleId } from './generated/rule-ids.mts';
import { ReviewCorpusKind } from './rules.mts';

/**
 * Defines the deepest chain of presets, counting the expanded preset itself, that one selection
 * may follow through nested preset references.
 */
export const ReviewPresetDepthLimit = 4;

/**
 * Defines the rules every review selection loads, whatever its include and exclude lists name.
 */
export const AlwaysLoadedReviewRuleIds = Object.freeze([RuleId.CodeReview] as const);

/**
 * Defines the readers a pull request review runs: the main review, which reads the code files, and
 * the test reviewer, which reads the test files the rules check and the lenses read.
 */
export const ReviewReader = Object.freeze({ Main: 'main', Tests: 'tests' } as const);

export type ReviewReader = (typeof ReviewReader)[keyof typeof ReviewReader];

/**
 * Defines the name of the test trigger every deleted test file matches.
 */
export const DeletedTestTriggerName = 'weakened-test';

/**
 * Defines the value each review check setting takes where no review and no config settles it.
 *
 * A main list holding only prose skips the built-in correctness review by default: measured across
 * review sessions, that review cost millions of cache-read tokens and minutes of wall time per run,
 * which a pull request of documentation alone does not repay.
 */
export const DefaultReviewChecks = Object.freeze({
  correctness: {
    effort: {
      [ReviewedFileContent.Code]: CorrectnessEffort.High,
      [ReviewedFileContent.Prose]: CorrectnessEffort.Skipped,
    },
    run: true,
    tests: TestScope.All,
  },
  lenses: { mode: LensesMode.Inline, run: true, tests: TestScope.Triggered },
  refutation: false,
  rules: { run: true, tests: TestScope.Triggered },
} as const satisfies ResolvedReviewChecks);

/**
 * Defines the review config that stands in where no review config module is loaded.
 */
export const DefaultReviewConfig: ReviewConfig = Object.freeze({
  checks: {
    correctness: DefaultReviewChecks.correctness,
    lenses: DefaultReviewChecks.lenses,
    rules: DefaultReviewChecks.rules,
  },
  files: {
    deleted: { reviewed: [] },
    formattingOnly: { exclude: [] },
    prose: [],
    tests: { match: [], triggers: { [DeletedTestTriggerName]: { paths: [] } } },
    unreviewable: [],
  },
  parallel: { maxSessions: 1, maxSubagents: 1, mode: ReviewParallelMode.Auto },
  presets: {},
  refutation: DefaultReviewChecks.refutation,
});

/**
 * Defines the check whose files each corpus of a review is bundled for.
 *
 * The grounded corpus holds the rules the selected lenses cite, so it follows the lenses.
 */
export const ReviewCheckByCorpusKind = Object.freeze({
  [ReviewCorpusKind.Focus]: ReviewCheck.Lenses,
  [ReviewCorpusKind.Grounded]: ReviewCheck.Lenses,
  [ReviewCorpusKind.Rules]: ReviewCheck.Rules,
} as const satisfies Record<ReviewCorpusKind, ReviewCheck>);

/**
 * Defines the status a review gives a changed file for each status GitHub lists it under, where
 * `null` leaves the file out of the review's changed files.
 */
export const ChangedFileStatusByPullRequestFileStatus = {
  [PullRequestFileStatus.Added]: ChangedFileStatus.Added,
  [PullRequestFileStatus.Changed]: ChangedFileStatus.Modified,
  [PullRequestFileStatus.Copied]: ChangedFileStatus.Added,
  [PullRequestFileStatus.Modified]: ChangedFileStatus.Modified,
  [PullRequestFileStatus.Removed]: ChangedFileStatus.Deleted,
  [PullRequestFileStatus.Renamed]: ChangedFileStatus.Renamed,
  [PullRequestFileStatus.Unchanged]: null,
} as const satisfies Record<PullRequestFileStatus, ChangedFileStatus | null>;
