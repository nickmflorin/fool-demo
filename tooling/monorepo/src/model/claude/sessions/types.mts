import type {
  RecordedToolUseKind,
  SessionActivityKind,
  StreamCandidateEvidence,
  StreamOutcomeKind,
} from './constants.mts';
import type { LiveSessions } from './live-sessions.mts';
import type { SessionTranscript } from '../session-transcript.mts';
import type { SessionTranscriptLocation } from '../transcript-types.mts';
import type {
  AgentsJsonSessionSchema,
  SessionRecordSchema,
  StoredClaimReleasesSchema,
  StoredSessionRecordSchema,
} from './schemas.mts';
import type { DateTime } from 'luxon';
import type { z } from 'zod';

export type LiveSession = z.infer<typeof AgentsJsonSessionSchema>;

export interface LiveSessionsReadOptions {
  readonly home: string;
  readonly readAgentsJson: () => null | string;
}

export interface LiveSessionsReadFromCliOptions {
  readonly home: string;
  /**
   * Whether the read lists the completed sessions beside the running ones.
   *
   * @default false
   */
  readonly includeCompleted?: boolean;
}

/**
 * Defines the directory a tool call ran in and the branch each worktree holds, which together place
 * the call's change on a branch.
 */
export interface ChangeScope {
  /**
   * The branch each worktree's path holds, or null for a worktree that holds none, with the primary
   * checkout first, as `git worktree list` orders them.
   *
   * Claude Code places its worktrees inside the primary checkout, under `.claude/worktrees/`, so a
   * worktree with no branch stays listed: left out, a path inside it would be placed on the primary
   * checkout's branch.
   */
  readonly branchByWorktree: ReadonlyMap<string, null | string>;
  readonly workingDirectory: null | string;
}

interface RecordedToolUseBase {
  /**
   * The latest timestamp on any transcript line up to and including the use's own line, or `null`
   * where none of those lines carries one.
   */
  readonly latestTimestamp: null | string;
  readonly workingDirectory: null | string;
}

interface RecordedCommand extends RecordedToolUseBase {
  readonly command: string;
  readonly kind: typeof RecordedToolUseKind.Command;
  readonly path?: never;
}

interface RecordedWrite extends RecordedToolUseBase {
  readonly command?: never;
  readonly kind: typeof RecordedToolUseKind.Write;
  readonly path: string;
}

/**
 * Defines a tool use that may change a branch, as a {@link SessionRecord} keeps it, which is never
 * a call the harness denied or a failed command that is one `git push` naming at most one branch or
 * carrying `--atomic`.
 */
export type RecordedToolUse = RecordedCommand | RecordedWrite;

/**
 * Defines what branch-session evidence keeps of one session's transcript.
 *
 * Holding every parsed transcript in memory at once exhausts the Node heap, so the record keeps no
 * reference to the transcript it was read from and each transcript can be freed in turn.
 */
export type SessionRecord = z.infer<typeof SessionRecordSchema>;

export type StoredClaimReleases = Partial<z.infer<typeof StoredClaimReleasesSchema>>;

export type StoredSessionRecord = z.infer<typeof StoredSessionRecordSchema>;

/**
 * Defines the clock the session record cache measures its lookback against.
 */
export interface SessionRecordCacheAtOptions {
  /**
   * The current time in milliseconds.
   *
   * @default Date.now
   */
  readonly now?: () => number;
}

/**
 * Defines the source a {@link SessionRecord} is read through for a session transcript.
 */
export interface ISessionRecordCache {
  /**
   * Reads the record derived from a transcript.
   */
  recordOf(transcript: SessionTranscript): SessionRecord;
}

/**
 * Defines one lookup of a session's release of its claim on a branch.
 */
export interface ClaimReleaseQuery {
  readonly branch: string;
  readonly sessionId: string;
}

/**
 * Defines one release a session records with {@link ClaimReleases.record}.
 */
export interface ClaimReleaseRecordOptions {
  readonly branches: readonly string[];
  readonly releasedAt: DateTime<true>;
  readonly sessionId: string;
}

/**
 * Defines the read of when a session released its claim on a branch.
 */
export interface IClaimReleases {
  /**
   * Reads the time a session released its claim on a branch, or returns null where it has released
   * none.
   */
  releasedAt(query: ClaimReleaseQuery): null | string;
}

export interface StreamChangeQuery {
  readonly branchByWorktree: ChangeScope['branchByWorktree'];
  readonly isForeignDirectory: (directory: string) => boolean;
  readonly releasedAtOf: (branch: string) => null | string;
  readonly stream: ReadonlySet<string>;
  readonly uses: readonly RecordedToolUse[];
}

/**
 * Defines the stream {@link BranchSessions.evidenceOf} gathers evidence for, and the live sessions,
 * worktrees, claim releases and branch owners it weighs.
 */
export interface StreamEvidenceOptions {
  readonly branchByWorktree: ChangeScope['branchByWorktree'];
  readonly branches: readonly string[];
  /**
   * The sessions still running, each with its name, the directory and the state Claude Code
   * reports for it, keyed by session id.
   *
   * Claude Code does not keep session names unique, and a transcript may record no name, so a
   * session's liveness is matched by its id.
   */
  readonly liveSessionById: ReadonlyMap<string, Pick<LiveSession, 'cwd' | 'name' | 'state'>>;
  readonly now: DateTime<true>;
  /**
   * The lookup of the repository that the `origin` remote of a directory's checkout names, which
   * answers null where it cannot be read.
   */
  readonly originRepositoryAt: IBranchSessionsGit['getOriginRepositoryAt'];
  readonly ownerSessionIdOf: (branch: string) => null | string;
  /**
   * The record of the branches each session has released its claim on, and when.
   */
  readonly releases: IClaimReleases;
  /**
   * The calling session's id, which is never counted among the ended sessions or the sessions
   * working in a worktree.
   */
  readonly selfSessionId?: string;
}

export interface IBranchSessionsGit {
  getBranchByWorktree(): ChangeScope['branchByWorktree'];
  /**
   * Reads which repository the `origin` remote of a directory's checkout names, the directory taken
   * relative to this checkout, or returns null where git cannot read it.
   */
  getOriginRepositoryAt(directory: string): null | string;
}

interface ShellPushBase {
  readonly branches: readonly string[];
  /**
   * Whether the push failing proves that none of its refs moved.
   *
   * Git updates each ref of a push on its own unless the push carries `--atomic`, so a failed push
   * of several refs may still have moved some of them.
   */
  readonly isAllOrNothing: boolean;
}

interface LocatedShellPush extends ShellPushBase {
  /**
   * The `-C` directory of the push, or `null` where it runs in the directory the command does.
   */
  readonly directory: null | string;
  readonly isOriginLocatable: true;
}

interface UnlocatedShellPush extends ShellPushBase {
  readonly directory?: never;
  readonly isOriginLocatable: false;
}

/**
 * Defines a `git push` found in a shell command, discriminated by whether the command's text shows
 * which checkout's `origin` remote it goes to.
 */
export type ShellPush = LocatedShellPush | UnlocatedShellPush;

/**
 * Defines the {@link ChangeScope} of a tool use together with the stream it is matched against and
 * the test that tells another repository's directory apart.
 */
export interface StreamChangeScope extends ChangeScope {
  readonly isForeignDirectory: (directory: string) => boolean;
  readonly stream: ReadonlySet<string>;
}

/**
 * Defines a live session that holds a branch, with the evidence it holds the branch by.
 */
export interface BranchHolder extends LiveSession {
  readonly evidence: StreamCandidateEvidence;
  /**
   * The latest modification time of any of the session's transcripts, its subagents' included, or
   * null where none was found.
   *
   * Claude Code writes a subagent's work to the subagent's own transcript, so a session's own
   * transcript can sit idle while its agents work.
   */
  readonly lastActivityAt: null | string;
}

/**
 * Defines a live session that writes to a branch or works in its worktree, with the branch and the
 * time of the session's last activity.
 */
export interface BranchSessionActivity extends LiveSession {
  readonly activity: typeof SessionActivityKind.Present | typeof SessionActivityKind.Writing;
  readonly branch: string;
  readonly lastActivityAt: null | string;
}

export interface SessionHolderOptions {
  readonly branches: readonly string[];
  readonly git: IBranchSessionsGit;
  readonly live: LiveSessions;
  readonly now: DateTime<true>;
  readonly selfSessionId: string;
}

export interface LiveBranchSessionsOptions {
  readonly home: string;
  readonly live: LiveSessions;
  /**
   * The calling session's id, whose transcript is left unread.
   */
  readonly selfSessionId: string;
}

/**
 * Defines the sessions {@link BranchSessions.ofScope} keeps: those still running, and those that
 * ended within the ended-session lookback, the calling session excepted.
 */
export interface BranchSessionsScope {
  /**
   * The cache the records of ended sessions' transcripts are read through, where one is given.
   */
  readonly cache?: ISessionRecordCache;
  /**
   * The ids of the sessions still running, whose transcripts are kept whatever their age.
   */
  readonly liveSessionIds: readonly string[];
  /**
   * The instant the ended-session lookback is measured back from.
   */
  readonly now: DateTime<true>;
  /**
   * The calling session's id, whose transcript is left unread.
   */
  readonly selfSessionId: string;
}

/**
 * Defines a {@link BranchSessionsScope} together with where the checkout's transcripts are filed.
 */
export interface LocatedBranchSessionsOptions
  extends BranchSessionsScope, SessionTranscriptLocation {}

/**
 * Defines the evidence {@link BranchSessions.classify} weighs: the names of the live sessions that
 * wrote to a stream, and the name of the live session that owns it where one does.
 */
export interface StreamEvidence {
  readonly changedSessionNames: readonly string[];
  readonly ownerName: null | string;
}

interface BesideOutcome {
  readonly kind: typeof StreamOutcomeKind.Beside;
  readonly ownerName: null | string;
  readonly sessionNames: readonly string[];
}

interface NoneOutcome {
  readonly kind: typeof StreamOutcomeKind.None;
  readonly ownerName: null | string;
  readonly sessionNames?: never;
}

/**
 * Defines what a stream's evidence calls for, discriminated by its `kind`.
 */
export type StreamOutcome = BesideOutcome | NoneOutcome;
