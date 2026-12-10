/**
 * Defines the decisions a sync of a branch's local worktree can reach.
 */
export const BranchWorktreeSyncKind = Object.freeze({
  Level: 'level',
  NoWorktree: 'no-worktree',
  Report: 'report',
  Reset: 'reset',
} as const);

export type BranchWorktreeSyncKind =
  (typeof BranchWorktreeSyncKind)[keyof typeof BranchWorktreeSyncKind];

/**
 * Defines the reasons a sync leaves a branch's worktree behind origin rather than resetting it.
 */
export const SyncHoldReasonKind = Object.freeze({
  DivergenceUnreadable: 'divergence-unreadable',
  FetchFailed: 'fetch-failed',
  LiveSession: 'live-session',
  SessionsUnreadable: 'sessions-unreadable',
  StatusUnreadable: 'status-unreadable',
  Uncommitted: 'uncommitted',
  Unpushed: 'unpushed',
} as const);

export type SyncHoldReasonKind = (typeof SyncHoldReasonKind)[keyof typeof SyncHoldReasonKind];

/**
 * Defines the reasons a writer's worktree or scratch branch is refused before anything is removed.
 */
export const WriterWorktreeRefusalReason = Object.freeze({
  NotAWorktree: 'not-a-worktree',
  OutsideManagedWorktrees: 'outside-managed-worktrees',
  OwnCheckout: 'own-checkout',
  ProtectedBranch: 'protected-branch',
  ScratchBranchHeldElsewhere: 'scratch-branch-held-elsewhere',
} as const);

export type WriterWorktreeRefusalReason =
  (typeof WriterWorktreeRefusalReason)[keyof typeof WriterWorktreeRefusalReason];

/**
 * Defines the reasons a release keeps a writer's worktree or its scratch branch.
 */
export const WriterWorktreeKeptReason = Object.freeze({
  BranchDeletionFailed: 'branch-deletion-failed',
  HeadNotOnRemote: 'head-not-on-remote',
  RemoteUnreadable: 'remote-unreadable',
  RemovalFailed: 'removal-failed',
  WorktreeHeadNotOnRemote: 'worktree-head-not-on-remote',
  WorktreeHeadUnreadable: 'worktree-head-unreadable',
} as const);

export type WriterWorktreeKeptReason =
  (typeof WriterWorktreeKeptReason)[keyof typeof WriterWorktreeKeptReason];

/**
 * Defines the commits a scratch worktree can check out.
 */
export const ScratchWorktreeSource = Object.freeze({
  Head: 'head',
  Index: 'index',
} as const);

export type ScratchWorktreeSource =
  (typeof ScratchWorktreeSource)[keyof typeof ScratchWorktreeSource];

/**
 * Defines the steps of a scratch worktree's life that a failure is reported at.
 */
export const ScratchWorktreeStep = Object.freeze({
  Make: 'make',
  Remove: 'remove',
} as const);

export type ScratchWorktreeStep = (typeof ScratchWorktreeStep)[keyof typeof ScratchWorktreeStep];

/**
 * Defines the prefix of a scratch worktree's directory name.
 */
export const ScratchWorktreePrefix = 'scratch-checks-';

/**
 * Defines the slash that ends the entry git lists for an ignored directory.
 */
export const TrailingSlash = /\/$/;

/**
 * Defines the name of a directory of installed packages.
 */
export const ModulesDirectoryName = 'node_modules';

/**
 * Defines the character that opens the name of a scope's directory of packages.
 */
export const ScopedPackagePrefix = '@';

/**
 * Defines the name of the manifest that marks a directory as a workspace.
 */
export const PackageManifestFileName = 'package.json';

/**
 * Defines the suffix of a TypeScript incremental build's state file.
 */
export const TypeScriptBuildInfoSuffix = '.tsbuildinfo';

/**
 * Defines the repository's default branch, which no writer's scratch branch may be.
 */
export const MainBranchName = 'main';

/**
 * Defines the ref namespace that holds the snapshots of a worktree's uncommitted work.
 */
export const RescueRefPrefix = 'refs/rescue/';

/**
 * Defines the ref namespace that holds branches.
 */
export const HeadsRefPrefix = 'refs/heads/';

/**
 * Defines how many leading characters of a commit's id end the name of its rescue ref.
 */
export const RescueShortShaLength = 10;

/**
 * Defines the message of the commit that records a worktree's uncommitted work.
 */
export const RescueCommitMessage = 'rescue: the uncommitted work of a worktree';

/**
 * Defines the author and committer of the commit that records a worktree's uncommitted work.
 */
export const RescueCommitIdentity = Object.freeze({
  email: 'rescue@localhost',
  name: 'rescue',
} as const);

/**
 * Defines the shape of the line git prints for a ref a push did not update, whether git or the
 * remote refused it.
 */
export const RejectedPushOutput = /\[(?:remote )?rejected\]/;

/**
 * Defines what pushing a ref can come to once git ran: the remote took the ref, or refused it.
 */
export const PushRefOutcome = Object.freeze({
  Pushed: 'pushed',
  Rejected: 'rejected',
} as const);

export type PushRefOutcome = (typeof PushRefOutcome)[keyof typeof PushRefOutcome];

/**
 * Defines the outcomes of rescuing a worktree's work.
 */
export const RescueOutcomeKind = Object.freeze({
  Clean: 'clean',
  Failed: 'failed',
  NothingToPush: 'nothing-to-push',
  Pushed: 'pushed',
  RejectedNonFastForward: 'rejected-non-fast-forward',
  Snapshot: 'snapshot',
} as const);

export type RescueOutcomeKind = (typeof RescueOutcomeKind)[keyof typeof RescueOutcomeKind];

/**
 * Defines the steps of a rescue that a failure is reported at.
 */
export const WorktreeRescueStep = Object.freeze({
  Head: 'head',
  List: 'list',
  Push: 'push',
  Snapshot: 'snapshot',
} as const);

export type WorktreeRescueStep = (typeof WorktreeRescueStep)[keyof typeof WorktreeRescueStep];
