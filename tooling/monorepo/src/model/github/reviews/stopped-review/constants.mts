import { ReviewCorpusLeadReader, ReviewCorpusTestsReader } from '../../../../config/rules.mts';
import { ReviewCorpusCoverageFindingKind } from '../../../rules/selection/reviewing/types.mts';

/**
 * Defines the causes for which a review stops before it posts.
 */
export const StoppedReviewCause = Object.freeze({
  BareLead: 'bare-lead',
  Coverage: 'coverage',
  ReaderCeiling: 'reader-ceiling',
  Report: 'report',
} as const);

/**
 * Defines the cause a stopped review records.
 */
export type StoppedReviewCause = (typeof StoppedReviewCause)[keyof typeof StoppedReviewCause];

/**
 * Defines the states a reader of a stopped review can be in.
 */
export const StoppedReviewReaderState = Object.freeze({
  Owed: 'owed',
  Reported: 'reported',
} as const);

/**
 * Defines the state a reader of a stopped review is in.
 */
export type StoppedReviewReaderState =
  (typeof StoppedReviewReaderState)[keyof typeof StoppedReviewReaderState];

/**
 * Defines the roles a reader of a review can take.
 */
export const StoppedReviewReaderRole = Object.freeze({
  Lead: 'lead',
  Slice: 'slice',
  TestLead: 'test-lead',
} as const);

/**
 * Defines the role a reader of a review takes.
 */
export type StoppedReviewReaderRole =
  (typeof StoppedReviewReaderRole)[keyof typeof StoppedReviewReaderRole];

/**
 * Defines the reasons a reader of a stopped review can still be owed.
 */
export const StoppedReviewOwedReason = Object.freeze({
  ...ReviewCorpusCoverageFindingKind,
  NoReport: 'no-report',
} as const);

/**
 * Defines a reason a reader of a stopped review is still owed.
 */
export type StoppedReviewOwedReason =
  (typeof StoppedReviewOwedReason)[keyof typeof StoppedReviewOwedReason];

/**
 * Defines the ways a stopped review records the launch of a reader that is still owed.
 */
export const StoppedReviewReaderLaunchKind = Object.freeze({
  /**
   * A reader with no launch recorded.
   */
  Never: 'never',
  /**
   * A reader whose launch prompt was saved, with the id of its agent where one was named.
   */
  Prompted: 'prompted',
  /**
   * A reader whose agent was named and whose launch prompt was not saved.
   */
  Unrecorded: 'unrecorded',
} as const);

export type StoppedReviewReaderLaunchKind =
  (typeof StoppedReviewReaderLaunchKind)[keyof typeof StoppedReviewReaderLaunchKind];

/**
 * Defines the states a stopped review's saved correctness-source text can be in when the review
 * resumes.
 */
export const StoppedReviewCorrectnessKind = Object.freeze({
  /**
   * A text the review saved whose file is no longer present.
   */
  Gone: 'gone',
  /**
   * The absence of any text, since the review saved none.
   */
  None: 'none',
  /**
   * A text the review saved whose file is still present.
   */
  Saved: 'saved',
} as const);

export type StoppedReviewCorrectnessKind =
  (typeof StoppedReviewCorrectnessKind)[keyof typeof StoppedReviewCorrectnessKind];

/**
 * Defines the failures that refuse to resume a stopped review.
 */
export const StoppedReviewResumeFailure = Object.freeze({
  CorpusMissing: 'corpus-missing',
  HeadMoved: 'head-moved',
} as const);

/**
 * Defines the failure that refused to resume a stopped review.
 */
export type StoppedReviewResumeFailure =
  (typeof StoppedReviewResumeFailure)[keyof typeof StoppedReviewResumeFailure];

/**
 * Defines the name of the file in the review directory that records a stopped review.
 */
export const StoppedReviewRecordFileName = 'stopped-review.json';

/**
 * Defines the name of the file in the review directory that holds a stopped review's notice.
 */
export const StoppedReviewNoticeFileName = 'stopped-review-notice.md';

/**
 * Defines the directory, inside the review directory, that holds the readers' saved prompt and
 * report files.
 */
export const StoppedReviewFilesDirectoryName = 'stopped-review';

/**
 * Defines the suffix that follows a reader's name in the name of its saved report file.
 */
export const StoppedReviewReportFileSuffix = '-report.md';

/**
 * Defines the suffix that follows a reader's name in the name of its saved prompt file.
 */
export const StoppedReviewPromptFileSuffix = '-prompt.md';

/**
 * Defines the length of the abbreviated head commit a stopped review's notice names.
 */
export const StoppedReviewShortHeadLength = 7;

/**
 * Defines the names a lead reader of a review takes.
 */
export const StoppedReviewLeadNamePattern = new RegExp(
  `^${ReviewCorpusLeadReader}(?:-[1-9]\\d*)?$`,
);

/**
 * Defines the name the test reviewer's lead reader takes.
 */
export const StoppedReviewTestLeadNamePattern = new RegExp(`^${ReviewCorpusTestsReader}$`);
