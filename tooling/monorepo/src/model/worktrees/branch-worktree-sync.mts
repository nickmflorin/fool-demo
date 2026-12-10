import type { Result } from '@tooling/lib/errors';
import { isPathUnder, realPathOf } from '@tooling/lib/fs';

import type {
  BranchWorktreeResetDecision,
  BranchWorktreeSyncDecision,
  BranchWorktreeSyncOptions,
  SessionOccupancy,
  SyncHoldReason,
  SyncSessionRef,
} from './types.mts';

import { Lazy } from '../base/lazy.mts';
import { BranchSessions } from '../claude/sessions/branch-sessions.mts';
import { OriginRemote, SessionActivityKind } from '../claude/sessions/constants.mts';

import { BranchWorktreeSyncKind, SyncHoldReasonKind } from './constants.mts';
import { WorktreeResetFailedError } from './errors.mts';

/**
 * Decides whether the local worktree of a pull request's branch can be reset to origin's copy, and
 * resets it.
 *
 * A worktree is reset only where it is clean, holds no unpushed commit and has no writing session.
 * A session that is in the worktree without writing to the branch is reported and never holds the
 * reset back.
 *
 * A rebase's replay pushes the new head and leaves the local ref where it was, so a commit origin
 * held before the rewrite is not counted as unpushed.
 */
export class BranchWorktreeSync {
  readonly #decision = new Lazy(() => this.#decide());
  readonly #lines = new Lazy(() => this.#render());
  readonly #options: BranchWorktreeSyncOptions;

  private constructor(options: BranchWorktreeSyncOptions) {
    this.#options = options;
  }

  /**
   * The decision for the branch's worktree: none to sync, level, reset, or left with its reasons.
   */
  public get decision(): BranchWorktreeSyncDecision {
    return this.#decision.value;
  }

  /**
   * The lines that report the decision, one per reason where the worktree is left.
   */
  public get lines(): readonly string[] {
    return this.#lines.value;
  }

  private get remoteBranch(): string {
    return `${OriginRemote}/${this.#options.branch}`;
  }

  private static idleLinesOf(sessions: readonly SyncSessionRef[]): readonly string[] {
    return sessions.map(
      ({ name, sessionId }) =>
        `- idle session ${name} (${sessionId}) is in it, and is not blocking`,
    );
  }

  private static reasonLineOf(reason: SyncHoldReason): string {
    switch (reason.kind) {
      case SyncHoldReasonKind.DivergenceUnreadable:
        return `its divergence from the remote branch could not be read: ${reason.detail}`;
      case SyncHoldReasonKind.FetchFailed:
        return 'origin could not be fetched, so the remote branch may be stale';
      case SyncHoldReasonKind.LiveSession:
        return (
          `writing session ${reason.session.name} (${reason.session.sessionId}) ` + 'is changing it'
        );
      case SyncHoldReasonKind.SessionsUnreadable:
        return `the live sessions could not be read: ${reason.detail}`;
      case SyncHoldReasonKind.StatusUnreadable:
        return `its status could not be read: ${reason.detail}`;
      case SyncHoldReasonKind.Uncommitted:
        return `it holds uncommitted changes: ${reason.paths.join(', ')}`;
      case SyncHoldReasonKind.Unpushed:
        return `it holds ${reason.ahead} commit(s) the remote branch does not`;
    }
  }

  #decide(): BranchWorktreeSyncDecision {
    const worktree = this.#options.git.getWorktreesByBranch().get(this.#options.branch);
    if (worktree === undefined) {
      return { kind: BranchWorktreeSyncKind.NoWorktree };
    }
    const isFetched = this.#options.git.fetchOrigin();
    const fetchReasons: readonly SyncHoldReason[] = isFetched
      ? []
      : [{ kind: SyncHoldReasonKind.FetchFailed }];
    const divergence = this.#options.git.getRemoteDivergence(this.#options.branch);
    if (divergence.error !== undefined) {
      const occupancy = this.#occupancyAt(worktree);
      return {
        idleSessions: occupancy.idleSessions,
        kind: BranchWorktreeSyncKind.Report,
        reasons: [
          ...fetchReasons,
          { detail: divergence.error.message, kind: SyncHoldReasonKind.DivergenceUnreadable },
          ...occupancy.reasons,
        ],
        worktree,
      };
    }
    if (isFetched && divergence.data.ahead === 0 && divergence.data.behind === 0) {
      return { kind: BranchWorktreeSyncKind.Level, worktree };
    }
    const occupancy = this.#occupancyAt(worktree);
    const reasons: readonly SyncHoldReason[] = [
      ...fetchReasons,
      ...this.#unpushedReasonsOf(divergence.data.ahead),
      ...occupancy.reasons,
    ];
    return reasons.length === 0
      ? {
          behind: divergence.data.behind,
          idleSessions: occupancy.idleSessions,
          kind: BranchWorktreeSyncKind.Reset,
          worktree,
        }
      : {
          idleSessions: occupancy.idleSessions,
          kind: BranchWorktreeSyncKind.Report,
          reasons,
          worktree,
        };
  }

  #occupancyAt(worktree: string): SessionOccupancy {
    const sessions = this.#sessionsAt(worktree);
    return {
      idleSessions: sessions.idleSessions,
      reasons: [...this.#uncommittedReasonsAt(worktree), ...sessions.reasons],
    };
  }

  #render(): readonly string[] {
    switch (this.decision.kind) {
      case BranchWorktreeSyncKind.Level:
        return [`${this.decision.worktree} is level with ${this.remoteBranch}`];
      case BranchWorktreeSyncKind.NoWorktree:
        return [`no local worktree holds ${this.#options.branch}, so nothing is brought level`];
      case BranchWorktreeSyncKind.Report:
        return [
          `${this.decision.worktree} is left as it is, not reset to ${this.remoteBranch}:`,
          ...this.decision.reasons.map(reason => `- ${BranchWorktreeSync.reasonLineOf(reason)}`),
          ...BranchWorktreeSync.idleLinesOf(this.decision.idleSessions),
        ];
      case BranchWorktreeSyncKind.Reset:
        return [
          `reset ${this.decision.worktree} to ${this.remoteBranch}: it was ` +
            `${this.decision.behind} commit(s) behind, clean, with no unpushed commit and no ` +
            'writing session',
          ...BranchWorktreeSync.idleLinesOf(this.decision.idleSessions),
        ];
    }
  }

  #sessionsAt(worktree: string): SessionOccupancy {
    const live = this.#options.readLiveSessions();
    if (live.error !== undefined) {
      return {
        idleSessions: [],
        reasons: [{ detail: live.error.message, kind: SyncHoldReasonKind.SessionsUnreadable }],
      };
    }
    const directory = realPathOf(worktree);
    const activity = BranchSessions.ofLive({
      home: this.#options.home,
      live: live.data,
      selfSessionId: this.#options.selfSessionId,
    }).activityOf({
      branches: [this.#options.branch],
      git: this.#options.git,
      live: live.data,
      now: this.#options.now,
      selfSessionId: this.#options.selfSessionId,
    });
    const writing = new Map(
      activity.flatMap(({ activity: kind, name, sessionId }) => {
        switch (kind) {
          case SessionActivityKind.Present:
            return [];
          case SessionActivityKind.Writing:
            return [[sessionId, { name, sessionId }] as const];
        }
      }),
    );
    const idle = new Map(
      [
        ...live.data.others(this.#options.selfSessionId).all.filter(({ cwd }) => {
          if (cwd === undefined) {
            return false;
          }
          const path = realPathOf(cwd);
          return path === directory || isPathUnder({ directory, path });
        }),
        ...activity,
      ].flatMap(({ name, sessionId }) =>
        writing.has(sessionId) ? [] : [[sessionId, { name, sessionId }] as const],
      ),
    );
    return {
      idleSessions: [...idle.values()],
      reasons: [...writing.values()].map(session => ({
        kind: SyncHoldReasonKind.LiveSession,
        session,
      })),
    };
  }

  #uncommittedReasonsAt(worktree: string): readonly SyncHoldReason[] {
    const uncommitted = this.#options.git.getUncommittedPathsAt(worktree);
    if (uncommitted.error !== undefined) {
      return [{ detail: uncommitted.error.message, kind: SyncHoldReasonKind.StatusUnreadable }];
    }
    return uncommitted.data.length === 0
      ? []
      : [{ kind: SyncHoldReasonKind.Uncommitted, paths: uncommitted.data }];
  }

  #unpushedReasonsOf(ahead: number): readonly SyncHoldReason[] {
    if (ahead === 0) {
      return [];
    }
    if (this.#options.previousHead === undefined) {
      return [{ ahead, kind: SyncHoldReasonKind.Unpushed }];
    }
    const ancestry = this.#options.git.isAncestor({
      ancestor: this.#options.branch,
      descendant: this.#options.previousHead,
    });
    if (ancestry.error !== undefined) {
      return [{ detail: ancestry.error.message, kind: SyncHoldReasonKind.DivergenceUnreadable }];
    }
    return ancestry.data ? [] : [{ ahead, kind: SyncHoldReasonKind.Unpushed }];
  }

  public static of(options: BranchWorktreeSyncOptions): BranchWorktreeSync {
    return new BranchWorktreeSync(options);
  }

  /**
   * Resets the worktree a reset decision names to origin's copy of the branch.
   */
  public reset(decision: BranchWorktreeResetDecision): Result<true, WorktreeResetFailedError> {
    const reset = this.#options.git.resetWorktreeTo({
      directory: decision.worktree,
      ref: this.remoteBranch,
    });
    if (reset.error !== undefined) {
      return {
        error: new WorktreeResetFailedError({
          branch: this.#options.branch,
          cause: reset.error,
          detail: reset.error.message,
          worktree: decision.worktree,
        }),
      };
    }
    return reset;
  }
}
