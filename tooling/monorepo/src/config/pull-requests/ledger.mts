/**
 * Defines how many days a merged or closed pull request's ledger record is kept before `prune` may
 * remove it.
 */
export const LedgerRetentionDays = 30;

/**
 * Defines the age past which an item still marked as posting is taken for an abandoned post.
 */
export const PostingStaleAfterMs = 60 * 60 * 1000;

/**
 * Defines the age past which another writer may adopt a ledger's lock.
 */
export const LedgerLockStaleAfterMs = 60 * 60 * 1000;

/**
 * Defines how long after its last reconcile a ledger counts as stale to an automatic pass.
 */
export const LedgerReconcileStaleAfterMs = 24 * 60 * 60 * 1000;

/**
 * Defines the most ledgers one automatic reconcile pass covers.
 */
export const LedgerReconcilePassLimit = 10;

/**
 * Defines how far a one-off write to a pull request has gone toward GitHub.
 */
export const WriteState = Object.freeze({
  Failed: 'failed',
  Posted: 'posted',
  Posting: 'posting',
  /**
   * A write GitHub may have carried out: its command was started and killed before it exited, or it
   * exited zero and its response could not be read.
   *
   * A zero exit means GitHub accepted the write and the comment exists even when its id is unread,
   * so recording it as failed would let a retry post a second copy.
   */
  Unknown: 'unknown',
} as const);

export type WriteState = (typeof WriteState)[keyof typeof WriteState];

/**
 * Defines the reasons a write the ledger already records is refused when it is posted again.
 */
export const RecordedWriteRefusal = Object.freeze({
  Duplicate: 'duplicate',
  Unknown: 'unknown',
} as const);

export type RecordedWriteRefusal = (typeof RecordedWriteRefusal)[keyof typeof RecordedWriteRefusal];

/**
 * Defines the refusal each recorded write state draws when the same write is posted again, or null
 * where it may be posted.
 */
export const RecordedWriteRefusals = Object.freeze({
  [WriteState.Failed]: null,
  [WriteState.Posted]: RecordedWriteRefusal.Duplicate,
  [WriteState.Posting]: RecordedWriteRefusal.Unknown,
  [WriteState.Unknown]: RecordedWriteRefusal.Unknown,
} as const satisfies Record<WriteState, null | RecordedWriteRefusal>);
