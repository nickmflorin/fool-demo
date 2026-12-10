import picomatch from 'picomatch';

import { RootInputPatterns } from '../../config/rebase.mts';
import { LockfilePath } from '../../config/regeneration.mts';
import { OriginRemote } from '../claude/sessions/constants.mts';

/**
 * Defines the classes a conflicted path falls into, each the kind of resolution it admits.
 */
export const ConflictClass = Object.freeze({
  AdjacentAdds: 'adjacent-adds',
  Generated: 'generated',
  RerereKnown: 'rerere-known',
  Residue: 'residue',
  WhitespaceOnly: 'whitespace-only',
} as const);

export type ConflictClass = (typeof ConflictClass)[keyof typeof ConflictClass];

/**
 * Defines the forms a mechanical resolution takes.
 */
export const ConflictResolutionKind = Object.freeze({
  Regenerate: 'regenerate',
  Text: 'text',
} as const);

export type ConflictResolutionKind =
  (typeof ConflictResolutionKind)[keyof typeof ConflictResolutionKind];

/**
 * Defines the grounds on which a rebase's scope verdict calls for verification or skips it.
 */
export const RebaseScopeReason = Object.freeze({
  ConflictsResolved: 'conflicts-resolved',
  /**
   * A rebase whose old and new base trees are identical.
   */
  NoBaseChange: 'no-base-change',
  /**
   * A base move whose changes reach nothing in the pull request.
   */
  NoOverlap: 'no-overlap',
  Overlap: 'overlap',
  /**
   * A base change that reaches nothing in the pull request but touches a file
   * {@link RootInputPatterns} matches.
   */
  RootInput: 'root-input',
  /**
   * A base change that reaches nothing in the closure, where the closure holds an import that did
   * not resolve.
   */
  UnresolvedImport: 'unresolved-import',
} as const);

export type RebaseScopeReason = (typeof RebaseScopeReason)[keyof typeof RebaseScopeReason];

/**
 * Defines whether each {@link RebaseScopeReason} calls for verification.
 */
export const RebaseScopeReasons = {
  [RebaseScopeReason.ConflictsResolved]: { verify: true },
  [RebaseScopeReason.NoBaseChange]: { verify: false },
  [RebaseScopeReason.NoOverlap]: { verify: false },
  [RebaseScopeReason.Overlap]: { verify: true },
  [RebaseScopeReason.RootInput]: { verify: true },
  [RebaseScopeReason.UnresolvedImport]: { verify: true },
} as const satisfies Record<RebaseScopeReason, { readonly verify: boolean }>;

export const DependencyManifests = Object.freeze([
  '.yarnrc.yml',
  'eslint.config.*',
  'package.json',
  'tsconfig*.json',
  LockfilePath,
]);

/**
 * Defines the matcher for the file names {@link DependencyManifests} names.
 */
export const isDependencyManifest = picomatch([...DependencyManifests], { dot: true });

/**
 * Defines the directory `posix.dirname` returns for a path at the repository's root.
 */
export const RepositoryRootDirectory = '.';

/**
 * Defines the file name of the manifest that lists the paths the conflict-resolver agent may edit.
 */
export const ConflictResolverManifestName = 'conflict-resolver-paths.json';

/**
 * Defines the ref git points at the commit a rebase is replaying.
 */
export const ReplayedCommitRef = 'REBASE_HEAD';

/**
 * Defines the ref a residue conflict's base side is read at.
 *
 * During a rebase, the base side of a conflict is the new base plus the commits already replayed
 * onto it, which is HEAD rather than the commit the rebase started onto.
 */
export const CheckedOutRef = 'HEAD';

/**
 * Defines the matcher for the repository-relative paths {@link RootInputPatterns} names.
 */
export const isRootInput = picomatch([...RootInputPatterns], { dot: true });

/**
 * Defines a line that opens or closes a conflict hunk in a file git left conflicted.
 */
export const ConflictMarkerPattern = /^(?:<{7,}|>{7,})(?: |$)/m;

/**
 * Defines a single-line import or re-export statement, capturing its binding clause and its module
 * specifier.
 *
 * It is the one kind of line whose order does not change what a module means, which is what makes
 * keeping both sides of an addition safe.
 */
export const ModuleStatementPattern =
  /^(?:import|export)\s+(?:type\s+)?([^;]*?)\s+from\s+(['"])([^'"]+)\2;?$/;

/**
 * Defines the capture group of {@link ModuleStatementPattern} that holds each part of a statement.
 */
export const ModuleStatementGroup = Object.freeze({
  Clause: 1,
  Specifier: 3,
} as const);

export type ModuleStatementGroup = (typeof ModuleStatementGroup)[keyof typeof ModuleStatementGroup];

/**
 * Defines the characters that separate the specifiers of an import or re-export clause.
 */
export const ModuleBindingSeparatorPattern = /[{},]/;

/**
 * Defines the name a specifier binds in its module, which is the last identifier where `as`
 * renames it.
 */
export const ModuleBindingNamePattern = /[\w$]+$/;

/**
 * Defines the characters whose presence marks a blob's text as unsafe to write back.
 *
 * U+FFFD is the replacement character a lossy UTF-8 decode inserts, and NUL marks binary content,
 * so text holding either is not the file's real content.
 */
export const UndecodableCharacters = Object.freeze(['�', '\0']);

/**
 * Defines the character that opens the query suffix of a module specifier, as a bundler's `?url`
 * and `?raw` imports carry.
 */
export const SpecifierQueryMarker = '?';

/**
 * Defines the character every relative module specifier opens with, `./` and `../` alike.
 */
export const RelativeSpecifierPrefix = '.';

/**
 * Defines the path segments that name the current directory and its parent.
 */
export const DotSegments = Object.freeze(['.', '..']);

/**
 * Defines the drive prefix that opens an absolute Windows path.
 */
export const DriveLetter = /^[A-Za-z]:/;

/**
 * Defines the characters that separate a path's segments on POSIX and on Windows.
 */
export const SegmentSeparator = /[/\\]/;

/**
 * Defines the prefix of the refs that hold a repository's own branches.
 */
export const LocalBranchRefPrefix = 'refs/heads/';

/**
 * Defines the line that opens a conflict hunk.
 */
export const ConflictHunkStartPattern = /^<{7,}(?: |$)/;

/**
 * Defines the line that closes a conflict hunk.
 */
export const ConflictHunkEndPattern = /^>{7,}(?: |$)/;

/**
 * Defines the two sides of a conflict, each also the name of the directory its files are written
 * under.
 */
export const ConflictSideName = Object.freeze({
  Base: 'base',
  Replayed: 'replayed',
} as const);

export type ConflictSideName = (typeof ConflictSideName)[keyof typeof ConflictSideName];

/**
 * Defines the name of the directory, inside the per-worktree git directory, that conflict sides
 * are written under.
 */
export const ConflictSidesDirectoryName = 'rebase-conflict-sides';

/**
 * Defines the text a conflict brief prints for a side on which the path is absent.
 */
export const AbsentSideText = '(absent on this side)';

/**
 * Defines the text a conflict brief prints for a side where no commit subject was found for the
 * path.
 */
export const NoSubjectText = '(none)';

/**
 * Defines the text a conflict brief prints for a path whose working-tree file holds no conflict
 * markers.
 */
export const NoHunksText = '(no conflict markers in the working tree)';

/**
 * Defines the outcomes a trial merge predicts for a rebase.
 */
export const TrialMergeVerdict = Object.freeze({
  Clean: 'clean',
  Conflicts: 'conflicts',
} as const);

export type TrialMergeVerdict = (typeof TrialMergeVerdict)[keyof typeof TrialMergeVerdict];

/**
 * Defines what resolving a rebase stop did with a conflicted path.
 */
export const RebaseConflictOutcome = Object.freeze({
  Regenerate: 'regenerate',
  Residue: 'residue',
  Resolved: 'resolved',
} as const);

export type RebaseConflictOutcome =
  (typeof RebaseConflictOutcome)[keyof typeof RebaseConflictOutcome];

/**
 * Defines what a pull request's rebase is decided under: a conflict with its base, or a push to the
 * branch it is stacked on.
 *
 * A stacked pull request is rebased where its branch is behind its base, never on GitHub's report
 * of a conflict, because right after a force-push to the base GitHub often reports the pull
 * request's mergeability as unknown.
 */
export const RebaseCause = Object.freeze({
  Conflict: 'conflict',
  Stacked: 'stacked',
} as const);

export type RebaseCause = (typeof RebaseCause)[keyof typeof RebaseCause];

/**
 * Defines the routes by which a pull request is rebased, or is not: by replay, in a writer, after a
 * bounded grace while a session writes beside the branch, or not at all.
 */
export const RebaseRoute = Object.freeze({
  Grace: 'grace',
  None: 'none',
  Replay: 'replay',
  Writer: 'writer',
} as const);

export type RebaseRoute = (typeof RebaseRoute)[keyof typeof RebaseRoute];

/**
 * Defines the grounds on which a pull request is not rebased.
 */
export const NoRebaseReason = Object.freeze({
  BaseClean: 'base-clean',
  BaseIncluded: 'base-included',
  NotOwn: 'not-own',
  SettingOff: 'setting-off',
  StackedSettingOff: 'stacked-setting-off',
} as const);

export type NoRebaseReason = (typeof NoRebaseReason)[keyof typeof NoRebaseReason];

/**
 * Defines the clause a verdict line prints for each {@link NoRebaseReason}.
 */
export const NoRebaseReasonWords = {
  [NoRebaseReason.BaseClean]: 'the branch does not conflict with its base',
  [NoRebaseReason.BaseIncluded]: "the branch already holds its base's head",
  [NoRebaseReason.NotOwn]: 'another author opened the pull request',
  [NoRebaseReason.SettingOff]: 'afterPush.conflicts is never in the pull request workflow settings',
  [NoRebaseReason.StackedSettingOff]:
    'afterPush.stacked.rebase is never in the pull request workflow settings',
} as const satisfies Record<NoRebaseReason, string>;

/**
 * Defines the clause a verdict line ends on where the rebase is put to the developer first, by the
 * cause whose setting is `ask`.
 */
export const AsksFirstSuffixes = {
  [RebaseCause.Conflict]: '; afterPush.conflicts is ask, so put the rebase to the developer first',
  [RebaseCause.Stacked]:
    '; afterPush.stacked.rebase is ask, so put the rebase to the developer first',
} as const satisfies Record<RebaseCause, string>;

/**
 * Defines the prefix of the refs that hold origin's branches as the last fetch left them.
 */
export const RemoteBranchRefPrefix = `refs/remotes/${OriginRemote}/` as const;

/**
 * Defines the command that levels the worktree holding a branch with the branch's replayed head.
 */
export const WorktreeSyncCommand = 'yarn workspace @tooling/agents pr-managing:sync-worktree';
