import type { Result } from '@tooling/lib/errors';

import type { LedgerKey } from './key.mts';
import type { ItemKey, ReconciliationFinding, RoundId, Sha, WriteEvent } from './record.mts';
import type { ILedgerStore } from './store.mts';
import type { ReviewWriteTargetKind } from '../../../../../config/pull-requests/review-write-classes.mts';
import type { WriteTarget } from '../../types.mts';
import type { NotOnGitHubKind, WithholdReason } from '../enums.mts';
import type { IllegalTransition, MissingOverrulingName } from '../errors/index.mts';
import type { LedgerSyncStatus, ReviewLedger } from '../review-ledger.mts';
import type { DateTime } from 'luxon';

/**
 * Defines one move applied to a ledger, which either yields the moved ledger or is refused.
 */
export type LedgerMove = (
  ledger: ReviewLedger,
) => Result<ReviewLedger, IllegalTransition | MissingOverrulingName>;

/**
 * Defines why a round's review is not on GitHub.
 */
export type NotOnGitHubReason =
  | {
      readonly kind: typeof NotOnGitHubKind.HeadMoved;
      readonly laterRound?: never;
      readonly previousHeadSha: Sha;
      readonly reason?: never;
    }
  | {
      readonly kind: typeof NotOnGitHubKind.PostModeNone;
      readonly laterRound?: never;
      readonly previousHeadSha?: never;
      readonly reason?: never;
    }
  | {
      readonly kind: typeof NotOnGitHubKind.Superseded;
      readonly laterRound: RoundId;
      readonly previousHeadSha?: never;
      readonly reason?: never;
    }
  | {
      readonly kind: typeof NotOnGitHubKind.Withheld;
      readonly laterRound?: never;
      readonly previousHeadSha?: never;
      readonly reason: WithholdReason;
    };

/**
 * Defines the target of an edit of a review comment or of a pull request conversation comment.
 */
export type EditedCommentTarget = Extract<
  WriteTarget,
  {
    readonly kind: typeof ReviewWriteTargetKind.Comment | typeof ReviewWriteTargetKind.IssueComment;
  }
>;

/**
 * Defines a body and the recorded write it is checked against as that write's posted body.
 */
export interface IsPostedBodyOptions {
  readonly body: string;
  readonly write: WriteEvent;
}

/**
 * Defines a review's live body and the review whose recorded writes it is judged against.
 */
export interface ReviewBodyLookup {
  readonly body: string;
  readonly reviewId: number;
}

/**
 * Defines an item that repeats an earlier one, beside the item kept.
 */
export interface DuplicateItem {
  readonly kept: ItemKey;
  readonly repeated: ItemKey;
}

/**
 * Defines the review whose body an edit changed, and the items the edit removed from that body.
 */
export interface BodyItemsRemoval {
  readonly githubReviewId: number;
  readonly items: readonly ItemKey[];
}

/**
 * Defines the clock, the session and the store a review ledger works with.
 */
export interface ReviewLedgerDependencies {
  readonly now: () => DateTime;
  readonly sessionId: string;
  readonly store: ILedgerStore;
}

/**
 * Defines which checkout's store holds a pull request's review ledger.
 */
export interface ReviewLedgerLocation {
  readonly checkoutRoot: string;
  readonly key: LedgerKey;
}

/**
 * Defines a search of one repository's ledgers for the one that records a payload.
 */
export interface ReviewLedgerPayloadSearch {
  readonly hash: string;
  readonly repository: Omit<LedgerKey, 'pullRequest'>;
}

/**
 * Defines a payload search over the store that a caller's dependencies carry.
 */
export interface ReviewLedgerPayloadLookup extends ReviewLedgerPayloadSearch {
  readonly dependencies: ReviewLedgerDependencies;
}

/**
 * Defines a payload search over the ledgers a checkout stores.
 */
export interface ReviewLedgerRepositoryLookup extends ReviewLedgerPayloadSearch {
  readonly checkoutRoot: string;
}

/**
 * Defines what the caller knows about the pull request that the author's readiness depends on.
 */
export interface ReadinessInput {
  /**
   * The item ids of the review rows a comment answers, which settle a posted item that sits only in
   * a review's body as ready.
   */
  readonly answeredRowIds: ReadonlySet<string>;
  /**
   * The author's request for a review, which settles readiness as ready.
   *
   * A re-requested review counts as ready whatever the posted items' threads say, by product
   * decision.
   */
  readonly isReviewRequested: boolean;
}

/**
 * Defines a reconciled ledger with the discrepancies its reconciliation found.
 */
export interface LedgerReconciliation {
  readonly findings: readonly ReconciliationFinding[];
  readonly ledger: ReviewLedger;
  readonly status: Exclude<LedgerSyncStatus, typeof LedgerSyncStatus.Stale>;
}
