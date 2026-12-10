import type { Result } from '@tooling/lib/errors';

import type {
  OriginRemoteError,
  PullRequestsNotOpenError,
  PullRequestStateReadError,
} from './errors.mts';
import type { PullRequestStates } from './pull-request-states.mts';
import type {
  BranchSessionActivity,
  BranchSessions,
  IBranchSessionsGit,
  LiveSessions,
  LiveSessionsUnreadableError,
  LocatedBranchSessionsOptions,
} from '../../../claude/index.mts';
import type { FeedbackThreadInput } from '../../reviews/feedback/types.mts';
import type { GitHubRepository } from '../../types.mts';
import type { BaseConflict, CheckState } from '../constants.mts';
import type { OpenPullRequestsError, OriginFetchError } from '../errors.mts';
import type { PullRequestStatus } from '../status.mts';
import type {
  IOpenPullRequestsClient,
  OpenPullRequest,
  PullRequestStatusInput,
} from '../types.mts';
import type { DateTime } from 'luxon';

/**
 * Defines how far a local branch and origin's copy of it have moved apart.
 */
export interface RemoteDivergence {
  /**
   * The commits the local branch holds that origin's copy lacks.
   */
  readonly ahead: number;
  /**
   * The commits origin's copy holds that the local branch lacks.
   */
  readonly behind: number;
}

/**
 * Defines the work a pull request's local worktree holds beside origin's copy of its branch.
 */
export interface PullRequestWorktreeFacts {
  /**
   * Whether the worktree holds uncommitted work, true also where git could not read it.
   */
  readonly hasUncommittedWork: boolean;
  /**
   * Whether the branch holds commits origin lacks, true also where git could not read it.
   */
  readonly hasUnpushedWork: boolean;
  /**
   * Whether origin holds commits the branch lacks, false where git could not read it.
   */
  readonly isBehindRemote: boolean;
  readonly path: string;
  readonly readFailures: readonly string[];
}

/**
 * Defines a branch's standing against a base: how many commits it is behind, whether it conflicts,
 * and the paths that conflict.
 */
export interface BaseStanding {
  readonly behind: null | number;
  readonly conflict: BaseConflict;
  readonly conflictPaths: readonly string[];
}

/**
 * Defines the state of an open pull request stacked on another, measured against the parent's head
 * branch.
 */
export interface PullRequestChildFacts {
  readonly behindParent: null | number;
  readonly conflict: BaseConflict;
  readonly conflictPaths: readonly string[];
  readonly headBranch: string;
  readonly number: number;
}

/**
 * Defines the state of one open pull request that an orchestrator schedules its operations from.
 */
export interface PullRequestStateFacts {
  readonly authorLogin: string;
  /**
   * The branch the pull request merges into.
   */
  readonly base: string;
  readonly behindBase: null | number;
  readonly checks: CheckState;
  readonly children: readonly PullRequestChildFacts[];
  /**
   * The pull request's standing against its base, read from a trial merge of its head onto origin's
   * copy of the base, or GitHub's own value where that read fails.
   */
  readonly conflict: BaseConflict;
  readonly conflictPaths: readonly string[];
  /**
   * The commit the pull request's branch points at.
   */
  readonly head: string;
  readonly headBranch: string;
  readonly isDraft: boolean;
  /**
   * Whether the pull request's author is the user the GitHub CLI is signed in as.
   */
  readonly isOwn: boolean;
  readonly number: number;
  readonly owner: null | string;
  readonly sessions: readonly BranchSessionActivity[];
  readonly title: string;
  /**
   * The count of the pull request's review threads not yet resolved.
   */
  readonly unresolvedThreads: number;
  /**
   * The local worktree that holds the pull request's branch, or null where none does.
   */
  readonly worktree: null | PullRequestWorktreeFacts;
}

/**
 * Defines the reads of a pull request's local worktree, each kept as it returned.
 */
export interface PullRequestWorktreeReading {
  readonly divergence: Result<RemoteDivergence, Error>;
  readonly path: string;
  readonly uncommittedPaths: Result<readonly string[], Error>;
}

/**
 * Defines the reads {@link PullRequestState.of} builds one pull request's state from.
 */
export interface PullRequestStateOptions {
  readonly children: readonly PullRequestChildFacts[];
  readonly listed: OpenPullRequest;
  readonly owner: null | string;
  readonly sessions: readonly BranchSessionActivity[];
  readonly standing: BaseStanding;
  readonly status: PullRequestStatus;
  readonly threads: readonly FeedbackThreadInput[];
  readonly worktree: null | PullRequestWorktreeReading;
}

/**
 * Defines the pull request one read of its status or its review threads names.
 */
export interface PullRequestReadOptions {
  readonly owner: string;
  readonly pullRequest: number;
  readonly repo: string;
}

/**
 * Defines the GitHub reads a {@link PullRequestStates} asks of a client.
 */
export interface IPullRequestStatesGitHub extends IOpenPullRequestsClient {
  /**
   * Reads a pull request's status: its branches, checks, mergeability, reviews and activity.
   */
  getPullRequestStatus(options: PullRequestReadOptions): Result<PullRequestStatusInput, Error>;
  /**
   * Reads a pull request's review threads, following every page.
   */
  getReviewThreads(options: PullRequestReadOptions): Result<readonly FeedbackThreadInput[], Error>;
}

/**
 * Defines the git operations a {@link PullRequestStates} asks of the checkout beside the branch
 * reads of its sessions: fetching origin's refs, comparing a head with a base, and reading a
 * branch's worktree.
 */
export interface IPullRequestStatesGit extends IBranchSessionsGit {
  fetchOriginRefs(refspecs: readonly string[]): Result<null, Error>;
  getBehindCount(options: PullRequestRevisionSpan): Result<number, Error>;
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
  trialMerge(options: PullRequestRevisionSpan): Result<PullRequestTrialMerge, Error>;
}

/**
 * Defines the part of the repository a {@link PullRequestStates} reads the sessions on the
 * checkout's branches from.
 */
export interface IPullRequestStatesSessions {
  /**
   * Builds the sessions a query over the checkout's branches can use.
   */
  sessions(options: LocatedBranchSessionsOptions): BranchSessions;
}

/**
 * Defines the pull requests {@link PullRequestStates.read} reads, and the checkout, clients, live
 * sessions and clock it reads them with.
 */
export interface ReadPullRequestStatesOptions {
  readonly checkoutRoot: string;
  readonly git: IPullRequestStatesGit;
  readonly github: IPullRequestStatesGitHub;
  /**
   * The home directory, under whose `.claude/projects` Claude Code keeps each session's
   * transcripts.
   */
  readonly home: string;
  readonly live: LiveSessions;
  readonly now: DateTime<true>;
  readonly numbers: readonly number[];
  readonly owner: string;
  readonly repo: string;
  readonly selfSessionId: string;
  readonly sessions: IPullRequestStatesSessions;
}

/**
 * Defines the git operations a {@link PullRequestStates.readAt} asks of the checkout, beside those
 * a {@link PullRequestStates.read} asks.
 */
export interface IPullRequestStatesCheckoutGit extends IPullRequestStatesGit {
  /**
   * Fetches from the origin remote, returning whether the fetch succeeded.
   */
  fetchOrigin(): boolean;
  /**
   * Resolves the GitHub repository the origin remote names, or `null` where it names none.
   */
  getOriginGitHubRepository(): GitHubRepository | null;
  /**
   * Reads the origin remote's URL, or `null` where the checkout has no origin remote.
   */
  getOriginUrl(): null | string;
}

/**
 * Defines the pull requests {@link PullRequestStates.readAt} reads, and the checkout, clients,
 * session reader and clock it reads them with.
 */
export interface ReadPullRequestStatesAtOptions extends Omit<
  ReadPullRequestStatesOptions,
  'git' | 'live' | 'owner' | 'repo'
> {
  readonly git: IPullRequestStatesCheckoutGit;
  readonly readLiveSessions: (home: string) => Result<LiveSessions, LiveSessionsUnreadableError>;
  /**
   * The sink for a notice the read raises without failing, such as the entries of the agents list
   * it skipped.
   */
  readonly warn: (notice: string) => void;
}

/**
 * Defines the states a {@link PullRequestStates.readAt} returns, with the GitHub repository the
 * checkout's origin remote names.
 */
export interface LocatedPullRequestStates {
  readonly owner: string;
  readonly repo: string;
  readonly states: PullRequestStates;
}

/**
 * Defines the errors a {@link PullRequestStates.readAt} can fail with.
 */
export type LocatedPullRequestStatesError =
  | LiveSessionsUnreadableError
  | OriginFetchError
  | OriginRemoteError
  | PullRequestStatesError;

/**
 * Defines what one read of the states shares across its pull requests: the options, the listing of
 * open pull requests, the sessions and the checkout's worktrees.
 */
export interface PullRequestStateReadContext {
  readonly branchByWorktree: ReturnType<IBranchSessionsGit['getBranchByWorktree']>;
  readonly listing: readonly OpenPullRequest[];
  readonly options: ReadPullRequestStatesOptions;
  readonly sessions: BranchSessions;
  readonly worktreeByBranch: ReadonlyMap<string, string>;
}

/**
 * Defines the two revisions a comparison reads between: the base and the head measured against it.
 */
export interface PullRequestRevisionSpan {
  readonly base: string;
  readonly head: string;
}

/**
 * Defines the outcome of merging a head onto a base without keeping the result: whether it merged
 * cleanly, and the paths that conflicted.
 */
export interface PullRequestTrialMerge {
  readonly clean: boolean;
  readonly paths: readonly string[];
}

/**
 * Defines the head and its branch, the base they are measured against, the conflict standing to
 * report where the read fails, and the git that reads them.
 */
export interface PullRequestStandingReadOptions {
  readonly base: string;
  readonly fallback: BaseConflict;
  readonly git: IPullRequestStatesGit;
  readonly head: string;
  readonly headBranch: string;
}

export interface PullRequestWorktreeReadOptions {
  readonly branch: string;
  readonly git: IPullRequestStatesGit;
  readonly path: string;
}

/**
 * Defines the errors a {@link PullRequestStates.read} can fail with.
 */
export type PullRequestStatesError =
  | OpenPullRequestsError
  | PullRequestsNotOpenError
  | PullRequestStateReadError;
