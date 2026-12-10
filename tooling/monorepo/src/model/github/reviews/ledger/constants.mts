import type { ClosedPullRequestState } from './types/index.mts';

import { PostMode, PullRequestState, RoundState, WithholdReason } from './enums.mts';

/**
 * Defines the newest ledger schema version this tooling reads, and the version it writes a ledger
 * as.
 *
 * Tooling of the earlier schema version drops a key it does not know when it saves, and reads a
 * later version as newer and never writes it. A quarantine marker survives only behind a version
 * that older tooling reads that way.
 *
 * Every checkout on a machine shares one ledger store, and a checkout on older tooling reads the
 * ledgers this tooling writes. A ledger that can hold a history event older tooling does not know
 * therefore takes a later version, which that tooling reads as newer and leaves alone. A ledger
 * left at the older version would fail older tooling's parse, and that tooling would quarantine it.
 */
export const LatestLedgerSchemaVersion = 7;

/**
 * Defines the withhold reason a round records for each way a pull request concluded.
 */
export const WithholdReasonOfClosedState = {
  [PullRequestState.Closed]: WithholdReason.Closed,
  [PullRequestState.Merged]: WithholdReason.Merged,
} as const satisfies Record<ClosedPullRequestState, WithholdReason>;

/**
 * Defines the ways a ledger synchronization can end.
 */
export const LedgerSyncOutcome = Object.freeze({
  Absent: 'absent',
  Busy: 'busy',
  Failed: 'failed',
  Quarantined: 'quarantined',
  ReadOnly: 'read-only',
  Reconciled: 'reconciled',
  Skipped: 'skipped',
} as const);

export type LedgerSyncOutcome = (typeof LedgerSyncOutcome)[keyof typeof LedgerSyncOutcome];

/**
 * Defines the steps of a ledger synchronization at which a failure is reported.
 *
 * The `Local` step is a failure of the local store or its lock, and the `Read` step a failure of a
 * GitHub read.
 */
export const LedgerSyncStep = Object.freeze({
  Local: 'local',
  Read: 'read',
  Save: 'save',
} as const);

export type LedgerSyncStep = (typeof LedgerSyncStep)[keyof typeof LedgerSyncStep];

/**
 * Defines the state a round starts in under each post mode.
 */
export const StartStateOfPostMode = {
  [PostMode.None]: RoundState.HeldLocal,
  [PostMode.Pending]: RoundState.Forming,
  [PostMode.Submit]: RoundState.Forming,
} as const satisfies Record<PostMode, RoundState>;

/**
 * Defines the state a round is left in once it is published under each post mode.
 */
export const PublishStateOfPostMode = {
  [PostMode.None]: RoundState.HeldLocal,
  [PostMode.Pending]: RoundState.Pending,
  [PostMode.Submit]: RoundState.Submitted,
} as const satisfies Record<PostMode, RoundState>;
