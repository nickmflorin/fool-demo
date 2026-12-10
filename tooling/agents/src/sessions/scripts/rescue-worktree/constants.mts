/**
 * Defines the two things the `rescue-worktree` command does: rescue a branch or list rescue refs.
 */
export const RescueWorktreeCommandKind = Object.freeze({
  List: 'list',
  Rescue: 'rescue',
} as const);

export type RescueWorktreeCommandKind =
  (typeof RescueWorktreeCommandKind)[keyof typeof RescueWorktreeCommandKind];

/**
 * Defines the target argument that lists rescue refs in place of rescuing a branch.
 */
export const RescueWorktreeListTarget = 'list';
