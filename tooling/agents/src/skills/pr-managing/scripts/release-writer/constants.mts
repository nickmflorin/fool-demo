/**
 * Defines the exit status of a release that refused its arguments or kept the writer's worktree.
 */
export const ReleaseWriterExitStatus = Object.freeze({
  Kept: 3,
  Refused: 1,
} as const);

export type ReleaseWriterExitStatus =
  (typeof ReleaseWriterExitStatus)[keyof typeof ReleaseWriterExitStatus];
