import type { Result } from '@tooling/lib/errors';

import type { OpenEarlierFindings } from './open-earlier-findings.mts';
import type { ReReviewVerdict } from '../../../../config/pull-requests/landing.mts';
import type { FeedbackReviewEvent } from '../feedback/constants.mts';
import type { FeedbackCommentInput, FeedbackThreadInput } from '../feedback/types.mts';
import type { ClosedItem, LedgerKey, LedgerUnreadable, ReviewLedger } from '../ledger/index.mts';
import type {
  ReviewCommitsSinceOptions,
  ReviewPullRequestCoordinates,
} from '../preparation/types.mts';

export const ReReviewSkipReasons = ['approved', 'no-verdict', 'own'] as const;

export type ReReviewSkipReason = (typeof ReReviewSkipReasons)[number];

export interface CommitsSinceInput {
  readonly commits: readonly {
    readonly authorLogin: null | string;
    readonly headline: string;
    readonly sha: string;
  }[];
  readonly isRewritten: boolean;
}

export interface ReReviewReviewInput {
  readonly body: string;
  readonly commitSha: string;
  readonly state: string;
  readonly submittedAt: string;
}

export interface ReReviewInput {
  readonly author: string;
  readonly comments: readonly FeedbackCommentInput[];
  readonly commitsSince: CommitsSinceInput;
  readonly headSha: string;
  readonly isDraft: boolean;
  readonly isReviewRequested: boolean;
  readonly number: number;
  readonly reviews: readonly ReReviewReviewInput[];
  readonly threads: readonly FeedbackThreadInput[];
  readonly title: string;
  readonly viewer: string;
}

export interface ReReviewReadReviewInput {
  readonly body: string;
  readonly commitSha: null | string;
  readonly state: string;
  readonly submittedAt: null | string;
}

export interface ReReviewSource extends Omit<ReReviewInput, 'commitsSince' | 'reviews'> {
  readonly reviews: readonly ReReviewReadReviewInput[];
}

export interface ReReviewThread {
  readonly isAnswered: boolean;
  readonly latestAuthorReply: null | string;
  readonly line: null | number;
  readonly openingText: string;
  readonly path: null | string;
}

export type ReReviewOutcome =
  | { readonly entry: ReReviewStandingDocument; readonly kind: 'standing' }
  | { readonly kind: 'skipped'; readonly reason: ReReviewSkipReason };

export interface ReReviewStandingDocument {
  readonly answeredThreads: number;
  readonly author: string;
  readonly commitsSince: number;
  readonly isDraft: boolean;
  readonly isReviewedHead: boolean;
  readonly isRewritten: boolean;
  readonly label: string;
  readonly number: number;
  readonly reviewedCommit: string;
  readonly threads: readonly ReReviewThread[];
  readonly title: string;
  readonly totalThreads: number;
  readonly verdict: ReReviewVerdict;
}

export interface ReReviewSkippedEntry {
  readonly number: number;
  readonly reason: ReReviewSkipReason;
}

/**
 * Defines the review state of a pull request that a re-review standing is read from.
 */
export type ReReviewStateRead = Pick<
  ReReviewSource,
  'author' | 'headSha' | 'isDraft' | 'isReviewRequested' | 'reviews' | 'threads' | 'viewer'
>;

/**
 * Defines the feedback on a pull request that a re-review standing is read from.
 */
export type ReReviewFeedbackRead = Pick<ReReviewSource, 'comments'>;

/**
 * Defines the pull request a feedback read covers and the participants it is read for.
 */
export interface ReReviewFeedbackOptions extends ReviewPullRequestCoordinates {
  readonly participants: Pick<ReReviewSource, 'author' | 'viewer'>;
}

/**
 * Defines the GitHub reads a re-review standing is built from.
 */
export interface IReReviewGitHub {
  getCommitsSince(options: ReviewCommitsSinceOptions): Result<CommitsSinceInput, Error>;
  getPullRequestFeedback(options: ReReviewFeedbackOptions): Result<ReReviewFeedbackRead, Error>;
  getReviewState(options: ReviewPullRequestCoordinates): Result<ReReviewStateRead, Error>;
}

/**
 * Defines the pull request a re-review standing is read for and the GitHub reads it is read
 * through.
 */
export interface ReReviewStandingReadOptions {
  readonly github: IReReviewGitHub;
  readonly number: number;
  readonly owner: string;
  readonly repo: string;
  readonly title: string;
}

/**
 * Defines what the open earlier findings of a pull request are counted from.
 */
export interface OpenEarlierFindingsOptions {
  readonly closed: readonly ClosedItem[];
  readonly isOwnPullRequest: boolean;
  readonly threads: readonly Pick<FeedbackThreadInput, 'id' | 'isResolved'>[];
}

/**
 * Defines the open earlier findings of a pull request, which hold a later review round's event.
 */
export interface IOpenEarlierFindings {
  readonly count: number;
  heldEventOf(event: FeedbackReviewEvent): FeedbackReviewEvent;
}

/**
 * Defines the review state of a pull request that its open earlier findings are read from.
 */
export interface OpenEarlierFindingsStateRead {
  readonly author: string;
  readonly threads: OpenEarlierFindingsOptions['threads'];
  readonly viewer: string;
}

/**
 * Defines the GitHub read the open earlier findings of a pull request are built from.
 */
export interface IOpenEarlierFindingsGitHub {
  getReviewState(
    options: ReviewPullRequestCoordinates,
  ): Result<OpenEarlierFindingsStateRead, Error>;
}

/**
 * Defines the pull request whose open earlier findings are read, and the GitHub and review ledger
 * reads they are read through.
 */
export interface OpenEarlierFindingsReadOptions {
  readonly coordinates: ReviewPullRequestCoordinates;
  readonly github: IOpenEarlierFindingsGitHub;
  readonly readLedger: (key: LedgerKey) => {
    readonly failure: LedgerUnreadable | null;
    readonly ledger: Pick<ReviewLedger, 'record'>;
  };
}

/**
 * Defines the outcome of reading a pull request's open earlier findings, beside the reason its
 * review ledger could not be read, or null where it was read.
 */
export interface OpenEarlierFindingsReading {
  readonly failure: LedgerUnreadable | null;
  readonly findings: Result<OpenEarlierFindings, Error>;
}

export interface ReReviewQueueDocument {
  readonly entries: readonly ReReviewStandingDocument[];
  readonly readyNumbers: readonly number[];
  readonly skipped: readonly ReReviewSkippedEntry[];
}
