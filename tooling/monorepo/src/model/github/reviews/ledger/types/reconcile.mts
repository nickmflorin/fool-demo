import type { Result } from '@tooling/lib/errors';

import type { GithubComment, GithubReview, GithubSnapshot } from './github.mts';
import type { LedgerChangesData } from './items.mts';
import type { LedgerKey } from './key.mts';
import type { Hash, ItemKey, PendingItem, ReconciliationFinding } from './record.mts';
import type { LedgerSyncOutcome, LedgerSyncStep } from '../constants.mts';
import type {
  ClosedState,
  GithubReviewState,
  LedgerAvailability,
  PendingState,
  PullRequestState,
} from '../enums.mts';
import type { LedgerSyncStatus } from '../review-ledger.mts';
import type { LedgerLock } from './store.mts';
import type { FeedbackItemRecord } from '../../feedback/types.mts';
import type { DateTime } from 'luxon';

export type SubmittedGithubReview = Extract<
  GithubReview,
  { readonly state: typeof GithubReviewState.Submitted }
>;

/**
 * Defines a GitHub comment with the review that holds it.
 */
export interface LocatedGithubComment {
  readonly comment: GithubComment;
  readonly review: GithubReview;
}

export interface CommentAdoption extends LocatedGithubComment {
  /**
   * The mark that the review the comment sits in is one a person made, rather than the round's own.
   */
  readonly isFromOutside?: boolean;
  readonly item: PendingItem;
}

export interface SubmittedCommentAdoption extends CommentAdoption {
  readonly review: SubmittedGithubReview;
}

/**
 * Defines the adoption of a submitted review's comment, with the thread that carries it and the
 * finding the closed item keeps, where it keeps one.
 */
export interface PlacedCommentAdoption {
  readonly adoption: SubmittedCommentAdoption;
  readonly feedback?: FeedbackItemRecord;
  readonly threadId: string;
}

/**
 * Defines the ledger changes a reconciliation made and the discrepancies it found.
 */
export interface ReconcileOutcome {
  readonly changes: LedgerChangesData;
  readonly findings: readonly ReconciliationFinding[];
}

/**
 * Defines the snapshot of GitHub a ledger is reconciled against, with the clock and the session.
 */
export interface ReconcilerContext {
  readonly now: DateTime;
  readonly session: string;
  readonly snapshot: GithubSnapshot;
}

/**
 * Defines a pull request's state, read with the {@link GithubSnapshot} a ledger is reconciled
 * against.
 */
export interface PullRequestSnapshot {
  readonly pullRequestState: PullRequestState;
  readonly snapshot: GithubSnapshot;
}

/**
 * Defines the GitHub reads a ledger synchronization needs.
 */
export interface IReviewSnapshotSource {
  read(key: LedgerKey): Result<PullRequestSnapshot, Error>;
}

/**
 * Defines the move of one ledger item from one state to another.
 */
export interface LedgerItemMove {
  readonly from: ClosedState | PendingState;
  readonly key: ItemKey;
  readonly to: ClosedState | PendingState;
}

/**
 * Defines the item moves between a previous ledger and a later one.
 */
export type LedgerDelta = readonly LedgerItemMove[];

/**
 * Defines the bounds on which ledgers a synchronization pass covers.
 */
export interface LedgerSyncRequest {
  readonly limit?: number;
  readonly staleAfterMs?: number;
}

/**
 * Defines the result of synchronizing one ledger, a variant for each {@link LedgerSyncOutcome}.
 */
export type LedgerSync =
  | {
      readonly availability: LedgerAvailability;
      readonly delta?: never;
      readonly findings?: never;
      readonly holder?: never;
      readonly isClosed?: never;
      readonly isHeadCompared?: never;
      readonly key: LedgerKey;
      readonly message?: never;
      readonly outcome: typeof LedgerSyncOutcome.ReadOnly;
      readonly pullRequestState?: never;
      readonly quarantinedPath?: never;
      readonly reason?: never;
      readonly status?: never;
      readonly step?: never;
      readonly unsettledWrites?: never;
    }
  | {
      readonly availability?: never;
      readonly delta: LedgerDelta;
      readonly findings: readonly ReconciliationFinding[];
      readonly holder?: never;
      readonly isClosed: boolean;
      readonly isHeadCompared: boolean;
      readonly key: LedgerKey;
      readonly message?: never;
      readonly outcome: typeof LedgerSyncOutcome.Reconciled;
      readonly pullRequestState: PullRequestState;
      readonly quarantinedPath?: never;
      readonly reason?: never;
      readonly status: Exclude<LedgerSyncStatus, typeof LedgerSyncStatus.Stale>;
      readonly step?: never;
      /**
       * The payload hashes of writes still posting or of unknown outcome.
       */
      readonly unsettledWrites: readonly Hash[];
    }
  | {
      readonly availability?: never;
      readonly delta?: never;
      readonly findings?: never;
      readonly holder: LedgerLock | null;
      readonly isClosed?: never;
      readonly isHeadCompared?: never;
      readonly key: LedgerKey;
      readonly message?: never;
      readonly outcome: typeof LedgerSyncOutcome.Busy;
      readonly pullRequestState?: never;
      readonly quarantinedPath?: never;
      readonly reason?: never;
      readonly status?: never;
      readonly step?: never;
      readonly unsettledWrites?: never;
    }
  | {
      readonly availability?: never;
      readonly delta?: never;
      readonly findings?: never;
      readonly holder?: never;
      readonly isClosed?: never;
      readonly isHeadCompared?: never;
      readonly key: LedgerKey;
      readonly message: string;
      readonly outcome: typeof LedgerSyncOutcome.Failed;
      readonly pullRequestState?: never;
      readonly quarantinedPath?: never;
      readonly reason?: never;
      readonly status?: never;
      readonly step: LedgerSyncStep;
      readonly unsettledWrites?: never;
    }
  | {
      readonly availability?: never;
      readonly delta?: never;
      readonly findings?: never;
      readonly holder?: never;
      readonly isClosed?: never;
      readonly isHeadCompared?: never;
      readonly key: LedgerKey;
      readonly message?: never;
      readonly outcome: typeof LedgerSyncOutcome.Absent;
      readonly pullRequestState?: never;
      readonly quarantinedPath?: never;
      readonly reason?: never;
      readonly status?: never;
      readonly step?: never;
      readonly unsettledWrites?: never;
    }
  | {
      readonly availability?: never;
      readonly delta?: never;
      readonly findings?: never;
      readonly holder?: never;
      readonly isClosed?: never;
      readonly isHeadCompared?: never;
      readonly key: LedgerKey;
      readonly message?: never;
      readonly outcome: typeof LedgerSyncOutcome.Quarantined;
      readonly pullRequestState?: never;
      readonly quarantinedPath: null | string;
      readonly reason?: never;
      readonly status?: never;
      readonly step?: never;
      readonly unsettledWrites?: never;
    }
  | {
      readonly availability?: never;
      readonly delta?: never;
      readonly findings?: never;
      readonly holder?: never;
      readonly isClosed?: never;
      readonly isHeadCompared?: never;
      readonly key: LedgerKey;
      readonly message?: never;
      readonly outcome: typeof LedgerSyncOutcome.Skipped;
      readonly pullRequestState?: never;
      readonly quarantinedPath?: never;
      readonly reason: string;
      readonly status?: never;
      readonly step?: never;
      readonly unsettledWrites?: never;
    };
