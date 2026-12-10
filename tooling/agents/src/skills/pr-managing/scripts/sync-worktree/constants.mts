/**
 * Defines the exit status of a sync whose reset failed or that left the worktree behind.
 */
export const SyncWorktreeExitStatus = Object.freeze({
  LeftBehind: 3,
  ResetFailed: 1,
} as const);

export type SyncWorktreeExitStatus =
  (typeof SyncWorktreeExitStatus)[keyof typeof SyncWorktreeExitStatus];

/**
 * Defines the line a dry run prints in place of the reset it would make.
 */
export const DryRunNotice = 'dry run: the reset was not made';
