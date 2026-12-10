import type { Result } from '@tooling/lib/errors';

import type {
  BranchWorktreeSyncKind,
  PushRefOutcome,
  RescueOutcomeKind,
  ScratchWorktreeSource,
  SyncHoldReasonKind,
} from './constants.mts';
import type { ScratchWorktreeFailedError, WorktreeRescueFailedError } from './errors.mts';
import type { LiveSessionsUnreadableError } from '../claude/sessions/errors.mts';
import type { LiveSessions } from '../claude/sessions/live-sessions.mts';
import type { IBranchSessionsGit, LiveSession } from '../claude/sessions/types.mts';
import type { RemoteDivergence } from '../github/pull-requests/state/types.mts';
import type { CommitAncestryOptions } from '../github/reviews/base-change/types.mts';
import type { DateTime } from 'luxon';

/**
 * Defines the worktree a reset moves and the ref it moves to.
 */
export interface WorktreeResetOptions {
  readonly directory: string;
  readonly ref: string;
}

/**
 * Defines the git operations a {@link BranchWorktreeSync} asks of the checkout.
 */
export interface IBranchWorktreeSyncGit extends IBranchSessionsGit {
  /**
   * Fetches from origin and drops the remote-tracking refs of branches origin no longer has.
   *
   * @returns {boolean} `true` where the fetch ran, and `false` where git failed.
   */
  fetchOrigin(): boolean;
  /**
   * Counts the commits a local branch and origin's copy of it each hold that the other lacks.
   */
  getRemoteDivergence(branch: string): Result<RemoteDivergence, Error>;
  /**
   * Lists the paths a worktree's working tree or index changes, untracked files included.
   */
  getUncommittedPathsAt(directory: string): Result<readonly string[], Error>;
  /**
   * Maps the branch each worktree has checked out to the worktree's path.
   */
  getWorktreesByBranch(): ReadonlyMap<string, string>;
  /**
   * Reads whether one commit is an ancestor of another.
   */
  isAncestor(options: CommitAncestryOptions): Result<boolean, Error>;
  /**
   * Resets a worktree's branch to a ref, refusing where a local change touches a file the reset
   * would change.
   */
  resetWorktreeTo(options: WorktreeResetOptions): Result<true, Error>;
}

/**
 * Defines the branch {@link BranchWorktreeSync.of} syncs, and the git, sessions and clock it reads
 * them with.
 */
export interface BranchWorktreeSyncOptions {
  readonly branch: string;
  readonly git: IBranchWorktreeSyncGit;
  readonly home: string;
  readonly now: DateTime<true>;
  /**
   * The branch's head on origin before a rebase rewrote it, whose commits origin already held.
   */
  readonly previousHead?: string;
  readonly readLiveSessions: () => Result<LiveSessions, LiveSessionsUnreadableError>;
  readonly selfSessionId: string;
}

interface UncommittedReason {
  readonly ahead?: never;
  readonly detail?: never;
  readonly kind: typeof SyncHoldReasonKind.Uncommitted;
  readonly paths: readonly string[];
  readonly session?: never;
}

interface UnpushedReason {
  readonly ahead: number;
  readonly detail?: never;
  readonly kind: typeof SyncHoldReasonKind.Unpushed;
  readonly paths?: never;
  readonly session?: never;
}

/**
 * Defines a live session a sync names, by its name and its session id.
 */
export type SyncSessionRef = Pick<LiveSession, 'name' | 'sessionId'>;

/**
 * Defines who is in a worktree: the sessions that do not hold back a reset, and the reasons that
 * do.
 */
export interface SessionOccupancy {
  readonly idleSessions: readonly SyncSessionRef[];
  readonly reasons: readonly SyncHoldReason[];
}

interface LiveSessionReason {
  readonly ahead?: never;
  readonly detail?: never;
  readonly kind: typeof SyncHoldReasonKind.LiveSession;
  readonly paths?: never;
  readonly session: SyncSessionRef;
}

interface FetchFailedReason {
  readonly ahead?: never;
  readonly detail?: never;
  readonly kind: typeof SyncHoldReasonKind.FetchFailed;
  readonly paths?: never;
  readonly session?: never;
}

interface UnreadableReason {
  readonly ahead?: never;
  readonly detail: string;
  readonly kind:
    | typeof SyncHoldReasonKind.DivergenceUnreadable
    | typeof SyncHoldReasonKind.SessionsUnreadable
    | typeof SyncHoldReasonKind.StatusUnreadable;
  readonly paths?: never;
  readonly session?: never;
}

/**
 * Defines one reason a sync leaves a worktree behind origin, discriminated by its `kind`.
 */
export type SyncHoldReason =
  | FetchFailedReason
  | LiveSessionReason
  | UncommittedReason
  | UnpushedReason
  | UnreadableReason;

interface NoWorktreeDecision {
  readonly behind?: never;
  readonly idleSessions?: never;
  readonly kind: typeof BranchWorktreeSyncKind.NoWorktree;
  readonly reasons?: never;
  readonly worktree?: never;
}

interface LevelDecision {
  readonly behind?: never;
  readonly idleSessions?: never;
  readonly kind: typeof BranchWorktreeSyncKind.Level;
  readonly reasons?: never;
  readonly worktree: string;
}

/**
 * Defines the decision to reset a worktree, the one decision {@link BranchWorktreeSync.reset}
 * accepts.
 */
export interface BranchWorktreeResetDecision {
  readonly behind: number;
  /**
   * The sessions in the worktree that are not writing to the branch.
   */
  readonly idleSessions: readonly SyncSessionRef[];
  readonly kind: typeof BranchWorktreeSyncKind.Reset;
  readonly reasons?: never;
  readonly worktree: string;
}

interface ReportDecision {
  readonly behind?: never;
  readonly idleSessions: readonly SyncSessionRef[];
  readonly kind: typeof BranchWorktreeSyncKind.Report;
  readonly reasons: readonly SyncHoldReason[];
  readonly worktree: string;
}

/**
 * Defines what a sync decides for a branch's worktree, discriminated by its `kind`.
 */
export type BranchWorktreeSyncDecision =
  | BranchWorktreeResetDecision
  | LevelDecision
  | NoWorktreeDecision
  | ReportDecision;

/**
 * Defines the git operations a {@link WriterWorktree} asks of the checkout.
 */
export interface IWriterWorktreeGit extends IWorktreeRescueGit {
  /**
   * Deletes a local branch, refusing one whose commits no other branch holds.
   */
  deleteBranch(name: string): Result<true, Error>;
  /**
   * Fetches from origin and drops the remote-tracking refs of branches origin no longer has.
   *
   * @returns {boolean} `true` where the fetch ran, and `false` where git failed.
   */
  fetchOrigin(): boolean;
  /**
   * Maps the path of every worktree to the branch it holds, or to null where it holds none, with
   * the primary checkout first.
   */
  getBranchByWorktree(): ReadonlyMap<string, null | string>;
  /**
   * Reads the commit a worktree has checked out.
   */
  getHeadAt(path: string): Result<string, Error>;
  /**
   * Tests whether one commit is an ancestor of another.
   */
  isAncestor(options: CommitAncestryOptions): Result<boolean, Error>;
  /**
   * Removes a worktree, refusing one that holds uncommitted work.
   */
  removeWorktree(path: string): Result<true, Error>;
}

/**
 * Defines the tree a scratch commit records and the commit it is made on.
 */
export interface ScratchCommitOptions {
  readonly parent: string;
  readonly tree: string;
}

/**
 * Defines the commit a detached worktree checks out and the path it is added at.
 */
export interface DetachedWorktreeOptions {
  readonly commit: string;
  readonly path: string;
}

/**
 * Defines the git operations a {@link ScratchWorktree} asks of the checkout.
 */
export interface IScratchWorktreeGit {
  /**
   * Adds a worktree at a path with a commit checked out and no branch, running no git hook.
   */
  addDetachedWorktree(options: DetachedWorktreeOptions): Result<true, Error>;
  /**
   * Records a tree as a commit on a parent, moving no ref, and returns the commit's id.
   */
  commitTree(options: ScratchCommitOptions): Result<string, Error>;
  /**
   * Resolves a ref to the id of the commit it names.
   */
  getCommitId(ref: string): Result<string, Error>;
  /**
   * Lists the untracked entries git ignores in the checkout, an ignored directory as one entry
   * ending in `/`.
   */
  getIgnoredEntries(): Result<readonly string[], Error>;
  /**
   * Removes a worktree, whatever uncommitted changes it holds.
   */
  removeWorktreeForcibly(path: string): Result<true, Error>;
  /**
   * Records the index as a tree and returns the tree's id.
   */
  writeIndexTree(): Result<string, Error>;
}

/**
 * Defines what a body run in a {@link ScratchWorktree} returned, beside the failure to remove the
 * worktree afterwards.
 *
 * @template T The value the body returns.
 */
export interface ScratchWorktreeRun<T> {
  /**
   * The failure to remove the worktree once the body returned, or null where it was removed.
   */
  readonly removalFailure: null | ScratchWorktreeFailedError;
  readonly result: T;
}

/**
 * Defines the checkout a {@link ScratchWorktree} is made from, the directory it is made under and
 * the commit it checks out.
 */
export interface ScratchWorktreeMakeOptions {
  readonly checkoutRoot: string;
  /**
   * The directory the worktree is made in, created where it is absent.
   */
  readonly directory: string;
  readonly git: IScratchWorktreeGit;
  /**
   * The commit the worktree checks out: `HEAD`, or a commit of the index's tree.
   */
  readonly source: ScratchWorktreeSource;
}

/**
 * Defines the writer's worktree {@link WriterWorktree.read} reads, the branches and head the writer
 * reported, and the checkout the command runs from.
 */
export interface WriterWorktreeReadOptions {
  readonly branch: string;
  readonly checkoutRoot: string;
  readonly git: IWriterWorktreeGit;
  readonly head: string;
  readonly path: string;
  readonly scratchBranch: string;
  /**
   * The source of the timestamp that names a rescue ref.
   */
  readonly stamp: () => string;
}

/**
 * Defines the commit pushed, the ref it is pushed to on a remote and, where given, the lease the
 * push is made under.
 */
export interface PushRefOptions {
  readonly destination: string;
  /**
   * The commit the remote's copy of the destination must hold for the push to go through, as a
   * lease pinned to that value.
   *
   * A bare lease is unsafe, because remote-tracking refs are shared across worktrees, so any fetch
   * refreshes the value a bare lease expects.
   */
  readonly expected?: string;
  readonly remote: string;
  readonly source: string;
}

/**
 * Defines the remote and the ref prefix whose refs are listed.
 */
export interface ListRemoteRefsOptions {
  readonly prefix: string;
  readonly remote: string;
}

/**
 * Defines a ref of a remote and the commit it names.
 */
export interface RemoteRef {
  readonly ref: string;
  readonly sha: string;
}

/**
 * Defines the git operations a {@link WorktreeRescue} asks of the checkout.
 */
export interface IWorktreeRescueGit {
  /**
   * Reads the commit a worktree has checked out.
   */
  getHeadAt(path: string): Result<string, Error>;
  /**
   * Tests whether one commit is an ancestor of another.
   */
  isAncestor(options: CommitAncestryOptions): Result<boolean, Error>;
  /**
   * Lists the refs of a remote under a prefix, each with the commit it names.
   */
  listRemoteRefs(options: ListRemoteRefsOptions): Result<readonly RemoteRef[], Error>;
  /**
   * Pushes a commit to a ref of a remote, and returns whether the remote took it or refused it.
   */
  pushRef(options: PushRefOptions): Result<PushRefOutcome, Error>;
  /**
   * Records a worktree's working tree, untracked files included, as a tree, or returns null where
   * that tree equals the tree of the worktree's HEAD.
   */
  snapshotTreeAt(directory: string): Result<null | string, Error>;
}

/**
 * Defines the git and the stamp source a {@link WorktreeRescue} is built over.
 */
export interface WorktreeRescueOptions {
  readonly git: IWorktreeRescueGit;
  readonly stamp: () => string;
}

/**
 * Defines a rescue that failed at one step.
 */
export interface RescueFailed {
  readonly error: WorktreeRescueFailedError;
  readonly kind: typeof RescueOutcomeKind.Failed;
}

/**
 * Defines the outcome of a push that took a worktree's head to its branch on origin.
 */
export interface UnpushedPushed {
  readonly head: string;
  readonly kind: typeof RescueOutcomeKind.Pushed;
  /**
   * The commit the push replaced on origin, or null where the branch was new on origin.
   */
  readonly oldHead: null | string;
}

/**
 * Defines the outcome of a push that found origin already holding the worktree's head.
 */
export interface UnpushedNothingToPush {
  readonly kind: typeof RescueOutcomeKind.NothingToPush;
}

/**
 * Defines the outcome of a push that origin refused as a non-fast-forward.
 */
export interface UnpushedRejected {
  readonly kind: typeof RescueOutcomeKind.RejectedNonFastForward;
}

/**
 * Defines what pushing a worktree's unpushed commits comes to, discriminated by its `kind`.
 */
export type PushUnpushedResult =
  | RescueFailed
  | UnpushedNothingToPush
  | UnpushedPushed
  | UnpushedRejected;

/**
 * Defines the outcome of a snapshot of uncommitted work that was pushed to a rescue ref.
 */
export interface SnapshotPushed {
  readonly commit: string;
  readonly kind: typeof RescueOutcomeKind.Snapshot;
  readonly ref: string;
}

/**
 * Defines the outcome of a snapshot of a worktree that holds no uncommitted work.
 */
export interface SnapshotClean {
  readonly kind: typeof RescueOutcomeKind.Clean;
}

/**
 * Defines what a snapshot of a worktree's uncommitted work comes to, discriminated by its `kind`.
 */
export type SnapshotResult = RescueFailed | SnapshotClean | SnapshotPushed;

/**
 * Defines what pushing a commit to a rescue ref comes to: the ref it was saved on, or the failure.
 */
export type HeadRescueResult = RescueFailed | SnapshotPushed;
