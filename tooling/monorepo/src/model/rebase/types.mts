import type { Result } from '@tooling/lib/errors';

import type {
  ConflictClass,
  ConflictResolutionKind,
  NoRebaseReason,
  RebaseCause,
  RebaseConflictOutcome,
  RebaseRoute,
  RebaseScopeReason,
  RebaseScopeReasons,
  RemoteBranchRefPrefix,
} from './constants.mts';
import type { AfterPushPolicy } from '../../config/pr-workflow.mts';
import type { RegenerationCommand } from '../../config/regeneration.mts';
import type { PullRequestStateFacts } from '../github/pull-requests/state/types.mts';
import type { IImportGraph } from '../imports/index.mts';
import type { DateTime } from 'luxon';

/**
 * Defines the conflict classes that have a mechanical resolution.
 */
export type ResolvableConflictClass = Exclude<ConflictClass, typeof ConflictClass.Residue>;

/**
 * Defines how a conflicted path is resolved: with the text to write, or by regenerating the file,
 * which carries its regeneration command and either the base text or a deletion.
 *
 * Continuing a rebase commits whatever the stop holds, so a generated file must get valid text or a
 * deletion, never conflict markers.
 */
export type ConflictResolution =
  | {
      readonly command: RegenerationCommand;
      readonly deleted: true;
      readonly kind: typeof ConflictResolutionKind.Regenerate;
      readonly text?: never;
    }
  | {
      readonly command: RegenerationCommand;
      readonly deleted?: never;
      readonly kind: typeof ConflictResolutionKind.Regenerate;
      readonly text: string;
    }
  | {
      readonly command?: never;
      readonly deleted?: never;
      readonly kind: typeof ConflictResolutionKind.Text;
      readonly text: string;
    };

/**
 * Defines the two revisions a comparison of changes runs between.
 */
export interface RevisionRange {
  readonly from: string;
  readonly to: string;
}

/**
 * Defines the base and the head whose common ancestor is asked for.
 */
export interface MergeBaseOptions {
  readonly base: string;
  readonly head: string;
}

/**
 * Defines the path, and the revision to read it at, whose last commit's subject is asked for.
 */
export interface LastCommitSubjectOptions {
  readonly path: string;
  readonly ref: string;
}

/**
 * Defines the blob ids of a conflicted path's three stages, each null where git holds no such
 * stage.
 */
export interface UnmergedStageIds {
  readonly ancestor: null | string;
  readonly base: null | string;
  readonly replayed: null | string;
}

/**
 * Defines the blob ids of a conflicted path's three stages that a union merge combines, all of
 * them present.
 */
export interface MergeFileBlobs {
  readonly ancestor: string;
  readonly base: string;
  readonly replayed: string;
}

/**
 * Defines the path, and the revision to read it at, whose text is asked for.
 */
export interface RevisionFileOptions {
  readonly path: string;
  readonly ref: string;
}

/**
 * Defines the git operations the rebase models ask of a checkout.
 *
 * @template E The error a git operation that reports its failure returns.
 */
export interface IRebaseGit<E extends Error = Error> {
  getBlobText(id: string): string;
  /**
   * Lists the paths a diff between two revisions changes, a rename listed as a deletion and an
   * addition.
   */
  getChangedPaths(range: RevisionRange): Result<readonly string[], E>;
  getConflictedPaths(): readonly string[];
  getFileTextAt(options: RevisionFileOptions): null | string;
  getLastCommitSubject(options: LastCommitSubjectOptions): null | string;
  getLinesAddedBetween(range: RevisionRange): null | readonly string[];
  getMergeBase(options: MergeBaseOptions): Result<string, E>;
  getRerereRemaining(): readonly string[];
  getTopLevel(): string;
  getUnmergedStageIds(path: string): UnmergedStageIds;
  isRerereActive(): boolean;
  mergeFileUnion(blobs: MergeFileBlobs): string;
}

/**
 * Defines the git object, of {@link IRebaseGit}, that a {@link RebaseConflicts} instance asks.
 */
export interface RebaseConflictsOptions {
  readonly git: IRebaseGit;
}

/**
 * Defines one side of a conflict: the subject of the commit that last changed the path there, and
 * the path's text on that side.
 */
export interface ConflictSide {
  readonly subject: null | string;
  readonly text: null | string;
}

/**
 * Defines one conflicted path in a report, which carries both sides only where the conflict has no
 * mechanical resolution.
 */
export type ConflictReportEntry =
  | {
      readonly base: ConflictSide;
      readonly hunks: readonly ConflictHunk[];
      readonly kind: typeof ConflictClass.Residue;
      readonly path: string;
      readonly replayed: ConflictSide;
    }
  | {
      readonly base?: never;
      readonly hunks?: never;
      readonly kind: ResolvableConflictClass;
      readonly path: string;
      readonly replayed?: never;
    };

/**
 * Defines what a scope verdict rests on: the count of paths the base changed, those among them that
 * reach the pull request, and the imports in its closure that did not resolve.
 */
export interface RebaseScopeFacts {
  readonly baseDiffCount: number;
  readonly intersection: readonly string[];
  readonly unresolved: readonly string[];
}

/**
 * Defines whether a rebase calls for verification, with the reason and the paths behind it.
 */
export type RebaseScopeVerdict = {
  readonly [Reason in RebaseScopeReason]: RebaseScopeFacts & {
    readonly reason: Reason;
    readonly verify: (typeof RebaseScopeReasons)[Reason]['verify'];
  };
}[RebaseScopeReason];

/**
 * Defines the revisions and the conflict outcome a rebase's scope verdict is asked about.
 */
export interface RebaseScopeQuery {
  readonly conflictsResolved: boolean;
  readonly head: string;
  readonly newBase: string;
  readonly oldBase: string;
  readonly pullRequestBase: string;
}

/**
 * Defines the git lookup that locates the conflict-resolver manifest, which sits in the
 * per-worktree git directory that only git can locate.
 */
export interface IConflictResolverManifestGit<E extends Error> {
  getGitPath(name: string): Result<string, E>;
}

/**
 * Defines the collaborators a {@link RebaseScope} is built over.
 */
export interface RebaseScopeDependencies {
  readonly git: IRebaseGit;
  readonly imports: IImportGraph;
}

/**
 * Defines what a scope verdict is decided from, beyond the {@link RebaseScopeFacts} it reports.
 */
export interface RebaseScopeVerdictInputs extends RebaseScopeFacts {
  readonly conflictsResolved: boolean;
  readonly rootInputs: readonly string[];
}

/**
 * Defines the {@link ConflictResolution} that regenerates a file.
 */
export type RegenerateResolution = Extract<
  ConflictResolution,
  { readonly kind: typeof ConflictResolutionKind.Regenerate }
>;

/**
 * Defines a generated path paired with the command that rebuilds it.
 */
export interface RegenerationOptions {
  readonly command: RegenerationCommand;
  readonly path: string;
}

/**
 * Defines the parts of a single-line import or re-export statement that
 * {@link ModuleStatementPattern} captures.
 */
export interface ModuleStatement {
  readonly clause: string;
  readonly specifier: string;
}

/**
 * Defines the blob and the revision one side of a conflict is read from.
 */
export interface ConflictSideOptions {
  readonly blob: null | string;
  readonly ref: string;
}

/**
 * Defines the class a conflicted path falls into, with what resolving it in that class needs.
 */
export type ConflictAnalysis =
  | {
      readonly command: RegenerationCommand;
      readonly kind: typeof ConflictClass.Generated;
      readonly stages?: never;
      readonly text?: never;
    }
  | {
      readonly command?: never;
      readonly kind: typeof ConflictClass.AdjacentAdds;
      readonly stages: MergeFileBlobs;
      readonly text?: never;
    }
  | {
      readonly command?: never;
      readonly kind: typeof ConflictClass.RerereKnown;
      readonly stages?: never;
      readonly text: string;
    }
  | {
      readonly command?: never;
      readonly kind: typeof ConflictClass.Residue;
      readonly stages: UnmergedStageIds;
      readonly text?: never;
    }
  | {
      readonly command?: never;
      readonly kind: typeof ConflictClass.WhitespaceOnly;
      readonly stages?: never;
      readonly text: string;
    };

/**
 * Defines the branch's head before a rebase and the base it is rebased onto, whose dropped
 * lockfile resolutions are asked for.
 */
export interface DroppedResolutionsQuery {
  readonly newBase: string;
  readonly oldHead: string;
}

/**
 * Defines a ref to origin's copy of a branch, as the last fetch left it.
 */
export type RemoteBranchRef = `${typeof RemoteBranchRefPrefix}${string}`;

/**
 * Defines the base and the head a trial merge combines.
 */
export interface TrialMergeQuery {
  readonly base: string;
  readonly head: string;
  /**
   * The commit the merge takes as the two sides' common ancestor, in place of the one git finds.
   */
  readonly mergeBase?: string | undefined;
}

/**
 * Defines the outcome of a trial merge, with the paths that conflict where it is not clean.
 */
export interface TrialMergeFacts {
  readonly clean: boolean;
  readonly paths: readonly string[];
}

/**
 * Defines the outcome of one conflicted path, which carries the command that regenerates the path
 * where the outcome is a regeneration.
 */
export type RebaseConflictOutcomeEntry =
  | {
      readonly command: RegenerationCommand;
      readonly kind: ConflictClass;
      readonly outcome: typeof RebaseConflictOutcome.Regenerate;
      readonly path: string;
    }
  | {
      readonly command?: never;
      readonly kind: ConflictClass;
      readonly outcome: Exclude<RebaseConflictOutcome, typeof RebaseConflictOutcome.Regenerate>;
      readonly path: string;
    };

/**
 * Defines the commits a replay copies and the commit it copies them onto.
 */
export interface ReplayOntoOptions {
  readonly onto: string;
  readonly range: RevisionRange;
  /**
   * The ref the replay reports the copied tip against, which it leaves where it is.
   */
  readonly ref: string;
}

/**
 * Defines a push of one commit to a branch on origin, leased on the commit the branch is expected
 * to hold.
 */
export interface LeasedPushOptions {
  readonly branch: string;
  readonly commit: string;
  /**
   * The commit origin's copy of the branch must still hold for the push to land.
   */
  readonly expected: string;
}

/**
 * Defines the git operations that deciding and replaying a pull request's rebase ask of a checkout.
 *
 * @template E The error a git operation that reports its failure returns.
 */
export interface IPullRequestRebaseGit<E extends Error = Error> {
  /**
   * Resolves the commit a ref points at.
   */
  getCommitId(ref: string): Result<string, E>;
  getMergeBase(options: MergeBaseOptions): Result<string, E>;
  /**
   * Pushes a commit to a branch on origin, refused where origin's copy of the branch no longer
   * holds the expected commit.
   */
  pushWithLease(options: LeasedPushOptions): Result<true, E>;
  /**
   * Copies the commits of a range onto a commit and returns the copy of the range's tip, moving no
   * ref and no worktree.
   */
  replayOnto(options: ReplayOntoOptions): Result<string, E>;
  /**
   * Merges a head into a base without touching the working tree or any ref, and reports whether
   * the merge is clean and which paths conflict.
   */
  trialMerge(query: TrialMergeQuery): Result<TrialMergeFacts, E>;
}

/**
 * Defines the facts of a pull request's state that its rebase verdict is decided from.
 */
export type PullRequestRebaseState = Pick<
  PullRequestStateFacts,
  'base' | 'conflict' | 'head' | 'headBranch' | 'isOwn' | 'number' | 'sessions' | 'worktree'
>;

/**
 * Defines what {@link PullRequestRebase.read} decides a pull request's rebase from.
 */
export interface PullRequestRebaseReadOptions {
  readonly cause: RebaseCause;
  /**
   * The time the ledger recorded the request for a checkpoint from the writing session, or `null`
   * where none was requested.
   */
  readonly checkpointRequestedAt: null | string;
  readonly git: IPullRequestRebaseGit;
  readonly now: DateTime<true>;
  /**
   * The commit the branch was cut from, where the base's history was rewritten since, taken as the
   * merge base in place of the one git finds.
   */
  readonly oldBase?: string | undefined;
  /**
   * The policy of the after-push setting the cause is decided under.
   */
  readonly policy: AfterPushPolicy;
  /**
   * The id of the calling session, which the command that levels a worktree names.
   */
  readonly sessionId: string;
  readonly state: PullRequestRebaseState;
}

/**
 * Defines how a pull request is rebased: by replay where a trial merge onto its base is clean, in a
 * writer where it conflicts, or not at all, for a reason.
 *
 * Where a session writes beside the branch, the verdict is instead a grace of bounded length, timed
 * from the ledger's checkpoint request, after which the rebase is decided again.
 */
export type RebaseVerdict =
  | {
      readonly branch: string;
      readonly head: string;
      readonly onto: RemoteBranchRef;
      readonly paths?: never;
      readonly reason?: never;
      readonly requestsCheckpoint?: never;
      readonly route: typeof RebaseRoute.Replay;
      readonly secondsLeft?: never;
      /**
       * The commit the replayed commits follow, the first of them being its child.
       */
      readonly upstream: string;
    }
  | {
      readonly branch?: never;
      readonly head?: never;
      readonly onto: RemoteBranchRef;
      readonly paths: readonly string[];
      readonly reason?: never;
      readonly requestsCheckpoint?: never;
      readonly route: typeof RebaseRoute.Writer;
      readonly secondsLeft?: never;
      readonly upstream?: never;
    }
  | {
      readonly branch?: never;
      readonly head?: never;
      readonly onto?: never;
      readonly paths?: never;
      readonly reason: NoRebaseReason;
      readonly requestsCheckpoint?: never;
      readonly route: typeof RebaseRoute.None;
      readonly secondsLeft?: never;
      readonly upstream?: never;
    }
  | {
      readonly branch?: never;
      readonly head?: never;
      readonly onto?: never;
      readonly paths?: never;
      readonly reason?: never;
      readonly requestsCheckpoint: boolean;
      readonly route: typeof RebaseRoute.Grace;
      readonly secondsLeft: number;
      readonly upstream?: never;
    };

/**
 * Defines the {@link RebaseVerdict} that rebases a pull request by replay.
 */
export type ReplayVerdict = Extract<RebaseVerdict, { readonly route: typeof RebaseRoute.Replay }>;

/**
 * Defines a branch replayed and pushed, with its head before and after.
 */
export interface ReplayedBranch {
  readonly branch: string;
  readonly head: string;
  readonly previousHead: string;
}

/**
 * Defines one conflict hunk of a conflicted file, with the lines of context around it.
 */
export interface ConflictHunk {
  /**
   * The 1-based line number, in the file, of the hunk's first line of context.
   */
  readonly firstLine: number;
  readonly lines: readonly string[];
}

/**
 * Defines a run of a file's lines by the 0-based indexes of its first and last line.
 */
export interface LineSpan {
  readonly first: number;
  readonly last: number;
}

/**
 * Defines the {@link ConflictReportEntry} of a conflict that has no mechanical resolution.
 */
export type ResidueConflictReportEntry = Extract<
  ConflictReportEntry,
  { readonly kind: typeof ConflictClass.Residue }
>;

/**
 * Defines the residue conflicts a {@link ConflictBriefs} briefs, and where it writes their sides.
 */
export interface ConflictBriefsOptions {
  /**
   * The directory each side's file is written under.
   */
  readonly directory: string;
  readonly entries: readonly ResidueConflictReportEntry[];
}

/**
 * Defines one side of a conflict as it is written to a file: the file's path and its text.
 */
export interface ConflictSideFile {
  readonly file: string;
  readonly text: string;
}

/**
 * Defines a residue conflict with the files its two sides are written to, each null where the path
 * is absent on that side.
 */
export interface ConflictBrief {
  readonly base: ConflictSideFile | null;
  readonly entry: ResidueConflictReportEntry;
  readonly replayed: ConflictSideFile | null;
}

/**
 * Defines the git lookup that locates the directory conflict sides are written under, which sits in
 * the per-worktree git directory that only git can locate.
 */
export interface IConflictSidesGit<E extends Error> {
  getGitPath(name: string): Result<string, E>;
}
