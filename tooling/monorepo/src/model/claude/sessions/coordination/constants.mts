/**
 * Defines the kinds of event that sessions record on a branch to coordinate with each other.
 */
export const BranchCoordinationEventKind = Object.freeze({
  CheckpointRequested: 'checkpoint-requested',
  Owned: 'owned',
  Pushed: 'pushed',
  Released: 'released',
  Rescued: 'rescued',
} as const);

export type BranchCoordinationEventKind =
  (typeof BranchCoordinationEventKind)[keyof typeof BranchCoordinationEventKind];

/**
 * Defines the reasons recording or reading a branch's coordination can fail.
 */
export const BranchCoordinationFailureReason = Object.freeze({
  InvalidEvent: 'invalid-event',
  InvalidPosition: 'invalid-position',
  InvalidSessionId: 'invalid-session-id',
  Unwritable: 'unwritable',
} as const);

export type BranchCoordinationFailureReason =
  (typeof BranchCoordinationFailureReason)[keyof typeof BranchCoordinationFailureReason];

/**
 * Defines the directory of a checkout's store that holds each branch's coordination files.
 */
export const BranchCoordinationDirectoryName = 'branch-coordination';

/**
 * Defines the file of a branch's coordination directory that holds its events, one per line.
 */
export const BranchCoordinationEventsFileName = 'events.jsonl';

/**
 * Defines the directory of a branch's coordination files that holds each session's read position.
 */
export const BranchCoordinationReadsDirectoryName = 'reads';

/**
 * Defines the extension of each session's read-position file.
 */
export const BranchCoordinationReadFileExtension = '.json';
