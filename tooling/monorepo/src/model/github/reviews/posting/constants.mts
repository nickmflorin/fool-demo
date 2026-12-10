/**
 * Defines the tool name a posting route hands the review-write recognizer beside its own command.
 */
export const RecognizedTool = 'Bash';

/**
 * Defines how an edit's target was checked before the edit was posted.
 *
 * `verified` means the target's current body matched the body the ledger records as posted, and
 * `unchecked` means no recorded body existed to check it against.
 */
export const EditPrecondition = Object.freeze({
  Unchecked: 'unchecked',
  Verified: 'verified',
} as const);

export type EditPrecondition = (typeof EditPrecondition)[keyof typeof EditPrecondition];

/**
 * Defines why a write GitHub accepted went unrecorded: the ledger was read-only, because it was
 * newer or unreadable, or the save after the post failed.
 */
export const UnrecordedWriteCause = Object.freeze({
  LedgerReadOnly: 'ledger-read-only',
  SaveFailed: 'save-failed',
} as const);

export type UnrecordedWriteCause = (typeof UnrecordedWriteCause)[keyof typeof UnrecordedWriteCause];
