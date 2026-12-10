import type {
  PullRequestChildFacts,
  PullRequestStateFacts,
  PullRequestStateOptions,
  PullRequestWorktreeFacts,
  PullRequestWorktreeReading,
} from './types.mts';
import type { BranchSessionActivity } from '../../../claude/index.mts';
import type { BaseConflict, CheckState } from '../constants.mts';

import { Lazy } from '../../../base/lazy.mts';

import { AbsentWord, DraftWords, FlagWords, UnreadWord } from './constants.mts';

/**
 * Owns the state of one open pull request that an orchestrator schedules its operations from.
 */
export class PullRequestState implements PullRequestStateFacts {
  readonly #options: PullRequestStateOptions;
  readonly #unresolvedThreads = new Lazy(
    () => this.#options.threads.filter(thread => !thread.isResolved).length,
  );
  readonly #worktree = new Lazy(() =>
    this.#options.worktree === null
      ? null
      : PullRequestState.worktreeFactsOf(this.#options.worktree),
  );

  private constructor(options: PullRequestStateOptions) {
    this.#options = options;
  }

  public get authorLogin(): string {
    return this.#options.listed.authorLogin;
  }

  public get base(): string {
    return this.#options.status.baseRef;
  }

  public get behindBase(): null | number {
    return this.#options.standing.behind;
  }

  public get checks(): CheckState {
    return this.#options.status.checks.state;
  }

  public get children(): readonly PullRequestChildFacts[] {
    return this.#options.children;
  }

  public get conflict(): BaseConflict {
    return this.#options.standing.conflict;
  }

  public get conflictPaths(): readonly string[] {
    return this.#options.standing.conflictPaths;
  }

  public get head(): string {
    return this.#options.status.headSha;
  }

  public get headBranch(): string {
    return this.#options.status.headRef;
  }

  public get isDraft(): boolean {
    return this.#options.status.isDraft;
  }

  public get isOwn(): boolean {
    return this.#options.listed.authorLogin === this.#options.status.viewer;
  }

  /**
   * The state's facts as a plain object, ready to serialize.
   */
  public get json(): PullRequestStateFacts {
    return {
      authorLogin: this.authorLogin,
      base: this.base,
      behindBase: this.behindBase,
      checks: this.checks,
      children: this.children,
      conflict: this.conflict,
      conflictPaths: this.conflictPaths,
      head: this.head,
      headBranch: this.headBranch,
      isDraft: this.isDraft,
      isOwn: this.isOwn,
      number: this.number,
      owner: this.owner,
      sessions: this.sessions,
      title: this.title,
      unresolvedThreads: this.unresolvedThreads,
      worktree: this.worktree,
    };
  }

  /**
   * The lines that report the state, the pull request's number and title first.
   */
  public get lines(): readonly string[] {
    const ownership = this.isOwn ? ' (own)' : '';
    return [
      `#${this.number} ${this.title}`,
      `  head ${this.headBranch} at ${this.#options.status.shortHeadSha}, base ${this.base}, ` +
        `${DraftWords[`${this.isDraft}`]}, author ${this.authorLogin}${ownership}`,
      `  conflict with base: ${this.conflict}${this.conflictPathsText}, ` +
        `behind base: ${this.behindBase ?? UnreadWord}, checks: ${this.checks}, ` +
        `unresolved threads: ${this.unresolvedThreads}`,
      this.worktreeLine,
      `  owner: ${this.owner ?? AbsentWord}`,
      this.sessionsLine,
      ...this.children.map(
        child =>
          `  stacked #${child.number} ${child.headBranch}: conflict ${child.conflict}, ` +
          `behind parent ${child.behindParent ?? UnreadWord}`,
      ),
    ];
  }

  public get number(): number {
    return this.#options.status.number;
  }

  public get owner(): null | string {
    return this.#options.owner;
  }

  public get sessions(): readonly BranchSessionActivity[] {
    return this.#options.sessions;
  }

  public get title(): string {
    return this.#options.listed.title;
  }

  public get unresolvedThreads(): number {
    return this.#unresolvedThreads.value;
  }

  public get worktree(): null | PullRequestWorktreeFacts {
    return this.#worktree.value;
  }

  private get conflictPathsText(): string {
    return this.conflictPaths.length === 0 ? '' : ` (${this.conflictPaths.join(', ')})`;
  }

  private get sessionsLine(): string {
    if (this.sessions.length === 0) {
      return `  sessions: ${AbsentWord}`;
    }
    return `  sessions: ${this.sessions
      .map(
        ({ activity, lastActivityAt, name }) =>
          `${name} ${activity} (last active ${lastActivityAt ?? UnreadWord})`,
      )
      .join(', ')}`;
  }

  private get worktreeLine(): string {
    if (this.worktree === null) {
      return `  worktree: ${AbsentWord}`;
    }
    const failures =
      this.worktree.readFailures.length === 0
        ? ''
        : `, read failures: ${this.worktree.readFailures.join('; ')}`;
    return (
      `  worktree ${this.worktree.path}: uncommitted work ` +
      `${FlagWords[`${this.worktree.hasUncommittedWork}`]}, unpushed commits ` +
      `${FlagWords[`${this.worktree.hasUnpushedWork}`]}, behind origin ` +
      `${FlagWords[`${this.worktree.isBehindRemote}`]}${failures}`
    );
  }

  private static worktreeFactsOf({
    divergence,
    path,
    uncommittedPaths,
  }: PullRequestWorktreeReading): PullRequestWorktreeFacts {
    return {
      hasUncommittedWork: uncommittedPaths.error !== undefined || uncommittedPaths.data.length > 0,
      hasUnpushedWork: divergence.error !== undefined || divergence.data.ahead > 0,
      isBehindRemote: divergence.error === undefined && divergence.data.behind > 0,
      path,
      readFailures: [uncommittedPaths.error, divergence.error].flatMap(error =>
        error === undefined ? [] : [error.message],
      ),
    };
  }

  public static of(options: PullRequestStateOptions): PullRequestState {
    return new PullRequestState(options);
  }
}
