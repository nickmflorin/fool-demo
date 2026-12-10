import type { Result } from '@tooling/lib/errors';

import type {
  StoppedReviewCause,
  StoppedReviewCorrectnessKind,
  StoppedReviewReaderState,
} from './constants.mts';
import type { StoppedReviewResumeError, StoppedReviewUnwritableError } from './errors.mts';
import type {
  StoppedReviewReaderLaunchSchema,
  StoppedReviewReaderSchema,
  StoppedReviewRecordSchema,
} from './schemas.mts';
import type { ReviewCorpusKind } from '../../../../config/rules.mts';
import type { Handoff } from '../../../handoffs/handoff.mts';
import type {
  ReviewCorpusReaderCoverage,
  ReviewCorpusReaderName,
} from '../../../rules/selection/reviewing/types.mts';
import type { z } from 'zod';

/**
 * Defines a reader of the review at its stop, as its coverage reports it.
 */
export type StoppedReviewSourceReader = ReviewCorpusReaderCoverage;

/**
 * Defines the state of a review at its stop, from which {@link StoppedReview.of} builds a stopped
 * review.
 */
export interface StoppedReviewSource {
  readonly cause: StoppedReviewCause;
  /**
   * The corpora the review planned.
   */
  readonly corpora: readonly ReviewCorpusKind[];
  /**
   * The file holding the correctness source's text, or `null` where the review saved none.
   */
  readonly correctnessFile: null | string;
  /**
   * The review directory the stopped review is written into.
   */
  readonly directory: string;
  /**
   * The readers the caller says returned a bad report, which are owed with no report whatever
   * their coverage shows.
   *
   * Coverage cannot see a reader whose agent returned a malformed report, so only the caller
   * knows. A name that is no reader of the review is refused with a
   * {@link StoppedReviewUnknownReaderError} rather than ignored.
   */
  readonly failedReaders?: readonly ReviewCorpusReaderName[];
  /**
   * The head commit the review was pinned to.
   */
  readonly head: string;
  /**
   * The number of the pull request under review.
   */
  readonly pullRequest: number;
  readonly readers: readonly StoppedReviewSourceReader[];
  /**
   * Every session whose transcripts hold a reader of the review, the stopping session included.
   *
   * A reader that reported in an earlier session leaves its transcript there, so a second stop
   * loses that session if only the latest id is kept.
   */
  readonly sessionIds: readonly string[];
  /**
   * The time the review stopped, as an ISO 8601 timestamp with an offset.
   */
  readonly stoppedAt: string;
}

export type StoppedReviewRecord = z.infer<typeof StoppedReviewRecordSchema>;

export type StoppedReviewReader = z.infer<typeof StoppedReviewReaderSchema>;

export type StoppedReviewReaderLaunch = z.infer<typeof StoppedReviewReaderLaunchSchema>;

/**
 * Defines the state of a stopped review's saved correctness-source text when the review resumes,
 * with the path of the file that holds it or held it.
 */
export type StoppedReviewCorrectness =
  | {
      readonly kind: typeof StoppedReviewCorrectnessKind.Gone;
      readonly path: string;
    }
  | {
      readonly kind: typeof StoppedReviewCorrectnessKind.None;
      readonly path?: never;
    }
  | {
      readonly kind: typeof StoppedReviewCorrectnessKind.Saved;
      readonly path: string;
    };

/**
 * Defines a reader of a stopped review that reported.
 */
export type StoppedReviewReportedReader = Extract<
  StoppedReviewReader,
  { readonly state: typeof StoppedReviewReaderState.Reported }
>;

/**
 * Defines a reader of a stopped review that is still owed.
 */
export type StoppedReviewOwedReader = Extract<
  StoppedReviewReader,
  { readonly state: typeof StoppedReviewReaderState.Owed }
>;

/**
 * Defines the readers of a stopped review, split by whether each reported.
 */
export interface StoppedReviewReadersByState {
  readonly owed: readonly StoppedReviewOwedReader[];
  readonly reported: readonly StoppedReviewReportedReader[];
}

/**
 * Defines a file a stopped review writes, such as a reader's saved prompt or report.
 */
export interface StoppedReviewReaderFile {
  readonly path: string;
  readonly text: string;
}

/**
 * Defines one reader of a stopped review with the file saved for it.
 */
export interface StoppedReviewEntry {
  /**
   * The prompt or report file saved for the reader, or `null` where it has none.
   */
  readonly file: null | StoppedReviewReaderFile;
  readonly reader: StoppedReviewReader;
}

/**
 * Defines the readers of a stopped review and the files saved for them.
 */
export interface StoppedReviewEntries {
  readonly files: readonly StoppedReviewReaderFile[];
  readonly readers: readonly StoppedReviewReader[];
}

/**
 * Defines a stopped review's record, with the reader files saved beside it.
 */
export interface StoppedReviewState {
  /**
   * The review directory the record and its files are written into.
   */
  readonly directory: string;
  /**
   * The reader files, each path relative to the review directory.
   */
  readonly files: readonly StoppedReviewReaderFile[];
  readonly record: StoppedReviewRecord;
}

/**
 * Defines the checkout a stopped review's handoff names.
 */
export interface StoppedReviewCheckout {
  /**
   * The checkout's branch, or `null` where the handoff names none.
   */
  readonly branch: null | string;
  /**
   * The time the handoff is created.
   */
  readonly created: string;
  /**
   * The root of the repository the handoff names.
   */
  readonly root: string;
  /**
   * The worktree's path, or `null` where the handoff names none.
   */
  readonly worktree: null | string;
}

/**
 * Defines what a stopped review hands to the review that resumes it.
 */
export interface StoppedReviewResumption extends StoppedReviewReadersByState {
  /**
   * The state of the correctness-source text the stopped review saved, at the resumption.
   */
  readonly correctness: StoppedReviewCorrectness;
  /**
   * The mark of a review whose own lead reader reported: `lead`, or in a run the lead named for
   * this pull request.
   */
  readonly hasLeadReport: boolean;
  /**
   * Every session whose transcripts hold a reader of the stopped review.
   */
  readonly sessionIds: readonly string[];
}

/**
 * Defines a review that stopped before it posted.
 */
export interface IStoppedReview {
  /**
   * Builds the handoff from which another session finishes the review.
   *
   * @param {StoppedReviewCheckout} checkout The checkout the handoff names.
   */
  handoffFor(checkout: StoppedReviewCheckout): Handoff;
  /**
   * The markdown notice that states where the review stopped and which readers are still owed.
   */
  readonly notice: string;
  /**
   * The readers still owed, each saved launch prompt's path resolved against the review directory.
   */
  readonly owed: readonly StoppedReviewOwedReader[];
  /**
   * The record written to the review directory.
   */
  readonly record: StoppedReviewRecord;
  /**
   * The readers that reported, each file path resolved against the review directory.
   */
  readonly reported: readonly StoppedReviewReportedReader[];
  /**
   * Resolves what the resuming review carries on from, where the pull request's head is still the
   * pinned one and the plan file of every planned corpus remains.
   *
   * @param {string} liveHead The pull request's current head.
   */
  resumptionAt(liveHead: string): Result<StoppedReviewResumption, StoppedReviewResumeError>;
  /**
   * Writes the record, the notice and every reader file into the review directory.
   *
   * @returns {Result<readonly string[], StoppedReviewUnwritableError>}
   *   The paths written, or the error of the first file that could not be written.
   */
  write(): Result<readonly string[], StoppedReviewUnwritableError>;
}
