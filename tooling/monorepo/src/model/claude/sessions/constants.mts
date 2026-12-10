import type { IClaimReleases } from './types.mts';

import { WorktreeToolName } from '../constants.mts';

/**
 * Defines the names of the tools that move a session into or out of a worktree.
 */
export const WorktreeToolNames: ReadonlySet<string> = new Set(Object.values(WorktreeToolName));

/**
 * Defines the evidence that makes a session a candidate for holding a stream.
 */
export const StreamCandidateEvidence = Object.freeze({
  RecentChange: 'recent-change',
  WorktreePresence: 'worktree-presence',
} as const);

export type StreamCandidateEvidence =
  (typeof StreamCandidateEvidence)[keyof typeof StreamCandidateEvidence];

/**
 * Defines the ways a live session can be tied to a branch.
 */
export const SessionActivityKind = Object.freeze({
  Absent: 'absent',
  Present: 'present',
  Writing: 'writing',
} as const);

export type SessionActivityKind = (typeof SessionActivityKind)[keyof typeof SessionActivityKind];

/**
 * Defines the states `claude agents --json` reports for a session.
 *
 * The Claude Code CLI documents these states but can add values in any release.
 */
export const AgentsJsonSessionState = Object.freeze({
  Blocked: 'blocked',
  Done: 'done',
  Failed: 'failed',
  Stopped: 'stopped',
  Working: 'working',
} as const);

export type AgentsJsonSessionState =
  (typeof AgentsJsonSessionState)[keyof typeof AgentsJsonSessionState];

/**
 * Defines the outcomes a stream's evidence can call for: other sessions writing beside the stream's
 * owner, or none writing.
 */
export const StreamOutcomeKind = Object.freeze({
  Beside: 'beside',
  None: 'none',
} as const);

export type StreamOutcomeKind = (typeof StreamOutcomeKind)[keyof typeof StreamOutcomeKind];

/**
 * Defines the kinds of tool use a {@link SessionRecord} keeps as able to change a branch.
 */
export const RecordedToolUseKind = Object.freeze({
  Command: 'command',
  Write: 'write',
} as const);

export type RecordedToolUseKind = (typeof RecordedToolUseKind)[keyof typeof RecordedToolUseKind];

/**
 * Defines the ways the output of `claude agents --json` can fail to be read.
 */
export const LiveSessionsUnreadableReason = Object.freeze({
  MalformedEntry: 'malformed-entry',
  NotAList: 'not-a-list',
  Unparsable: 'unparsable',
  Unread: 'unread',
} as const);

export type LiveSessionsUnreadableReason =
  (typeof LiveSessionsUnreadableReason)[keyof typeof LiveSessionsUnreadableReason];

/**
 * Defines how long `claude agents --json` may run before it is abandoned.
 */
export const AgentsJsonTimeoutMs = 5000;

/**
 * Defines the entrypoints Claude Code's session registry records for the sessions that hold
 * nothing: the VS Code chat panel, and a headless run such as `claude -p`.
 *
 * `claude agents --json` lists a headless run as an interactive session in its working
 * directory, so the check runner's own judge would otherwise hold the branch it is judging.
 */
export const NonHolderSessionEntrypoints: ReadonlySet<string> = new Set([
  'claude-vscode',
  'sdk-cli',
  'sdk-py',
  'sdk-ts',
]);

/**
 * Defines the segments of the directory Claude Code places a checkout's worktrees in.
 */
export const ClaudeWorktreesSegments = ['.claude', 'worktrees'] as const;

/**
 * Defines the git subcommand that records a commit on the checked-out branch.
 */
export const CommitSubcommand = 'commit';

/**
 * Defines the git global option that runs a command as if git were started in another directory.
 */
export const DirectoryOption = '-C';

/**
 * Defines the remote whose repository tells where a `git push` goes.
 */
export const OriginRemote = 'origin';

/**
 * Defines the path that names this checkout to a lookup that reads directories relative to it.
 */
export const OwnDirectory = '.';

/**
 * Defines the shape of a shell token that changes the directory the commands after it run in, a
 * subshell's opening parenthesis included.
 */
export const DirectoryChangeToken = /(?:^|\()(?:cd|pushd)$/;

/**
 * Defines the shape of a subshell's opening parentheses on a token that holds no other
 * parenthesis, so that a command substitution is left whole.
 */
export const SubshellOpener = /^\(+(?=[^()]*$)/;

/**
 * Defines the shape of a token that ends in a subshell's closing parentheses and holds no other
 * parenthesis, capturing what precedes them.
 */
export const SubshellClosedToken = /^([^()]*?)\)+$/;

/**
 * Defines the shape of a shell token that opens a redirection, such as `>`, `2>&1` or `&>`.
 */
export const RedirectionToken = /^(?:\d*[<>]|&>)/;

/**
 * Defines the shape of a redirection that copies or closes a file descriptor, which no target word
 * follows.
 */
export const DescriptorCopyToken = /&(?:\d+|-)$/;

/**
 * Defines the `git push` option that has the remote apply every ref of the push or none of them, so
 * that a failed push carrying it moved no ref.
 */
export const AtomicPushOption = '--atomic';

/**
 * Defines the `git push` options that push refs beyond any one the command names.
 *
 * Git updates each ref of such a push on its own, so a push that exits non-zero may still have
 * moved some of them.
 */
export const ManyRefPushOptions: ReadonlySet<string> = new Set([
  '--all',
  '--branches',
  '--follow-tags',
  '--mirror',
  '--tags',
]);

/**
 * Defines the character that makes a `git push` refspec a glob, which can match several refs.
 */
export const RefspecGlob = '*';

/**
 * Defines the shape of a token that points git at a repository other than its directory's.
 */
export const RepositoryOverrideToken = /^(?:GIT_DIR=|--git-dir|--work-tree)/;

/**
 * Defines, for each Claude Code tool that writes a file, the input field that names its path.
 */
export const WritePathFieldByTool: ReadonlyMap<string, string> = new Map([
  ['Edit', 'file_path'],
  ['MultiEdit', 'file_path'],
  ['NotebookEdit', 'notebook_path'],
  ['Write', 'file_path'],
]);

/**
 * Defines the ways recording a claim release can fail.
 */
export const ClaimReleaseFailureReason = Object.freeze({
  InvalidSessionId: 'invalid-session-id',
  Unwritable: 'unwritable',
} as const);

export type ClaimReleaseFailureReason =
  (typeof ClaimReleaseFailureReason)[keyof typeof ClaimReleaseFailureReason];

/**
 * Defines the directory of a checkout's store that holds the claim releases.
 */
export const ClaimReleasesDirectoryName = 'claim-releases';

/**
 * Defines the extension of each session's file of claim releases.
 */
export const ClaimReleaseFileExtension = '.json';

/**
 * Defines the directory of a checkout's store that holds the cached session records.
 */
export const SessionRecordCacheDirectoryName = 'session-records';

/**
 * Defines the extension of each cached session record's file.
 */
export const SessionRecordCacheFileExtension = '.json';

/**
 * Defines the hash a transcript's path is digested with to name its cached record's file.
 */
export const SessionRecordCacheKeyHash = 'sha256';

/**
 * Defines the version of the derivation of a {@link SessionRecord} that the cached records were
 * stored under, so that a record derived another way is never read back.
 */
export const SessionRecordCacheVersion = 'v1';

/**
 * Defines the claim releases of a checkout with no store to read, in which no session has released
 * any branch.
 */
export const NoClaimReleases = Object.freeze({ releasedAt: () => null }) satisfies IClaimReleases;
