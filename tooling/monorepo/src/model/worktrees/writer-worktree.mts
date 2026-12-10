import { join } from 'node:path';

import type { Result } from '@tooling/lib/errors';
import { isPathUnder, realPathOf } from '@tooling/lib/fs';

import type { WriterWorktreeReadOptions } from './types.mts';

import { Paths } from '../../config/paths.mts';
import { Lazy } from '../base/lazy.mts';
import { OriginRemote } from '../claude/sessions/constants.mts';

import {
  MainBranchName,
  WriterWorktreeKeptReason,
  WriterWorktreeRefusalReason,
} from './constants.mts';
import {
  RemoteBranchUnreadableError,
  WriterWorktreeKeptError,
  WriterWorktreeRefusedError,
} from './errors.mts';
import { WorktreeRescue } from './worktree-rescue.mts';

/**
 * Owns a writer's throwaway worktree and scratch branch, and removes both once origin's copy of
 * the pull request's branch holds the head the writer reported.
 *
 * A release that keeps a worktree whose head origin lacks first pushes that head to a rescue ref.
 */
export class WriterWorktree {
  readonly #options: WriterWorktreeReadOptions;
  readonly #remoteHoldsHead = new Lazy(() => this.#readRemoteHoldsHead());
  readonly #rescue: WorktreeRescue;

  private constructor(options: WriterWorktreeReadOptions) {
    this.#options = options;
    this.#rescue = WorktreeRescue.of({ git: options.git, stamp: options.stamp });
  }

  /**
   * The line that reports the worktree and the scratch branch as removed.
   */
  public get releasedLine(): string {
    return (
      `removed the writer's worktree ${this.#options.path} and deleted its scratch branch ` +
      `${this.#options.scratchBranch}`
    );
  }

  /**
   * Whether origin's copy of the pull request's branch holds the writer's head, read after a fetch.
   */
  public get remoteHoldsHead(): Result<boolean, RemoteBranchUnreadableError> {
    return this.#remoteHoldsHead.value;
  }

  private static refusalOf({
    branch,
    checkoutRoot,
    git,
    path,
    scratchBranch,
  }: WriterWorktreeReadOptions): null | WriterWorktreeRefusalReason {
    if (scratchBranch === branch || scratchBranch === MainBranchName) {
      return WriterWorktreeRefusalReason.ProtectedBranch;
    }
    if (path === realPathOf(checkoutRoot)) {
      return WriterWorktreeRefusalReason.OwnCheckout;
    }
    const branchByWorktree = git.getBranchByWorktree();
    const primaryCheckout = branchByWorktree.keys().next();
    if (
      primaryCheckout.done === true ||
      !isPathUnder({ directory: join(primaryCheckout.value, Paths.claude.worktrees.path), path })
    ) {
      return WriterWorktreeRefusalReason.OutsideManagedWorktrees;
    }
    if (!branchByWorktree.has(path)) {
      return WriterWorktreeRefusalReason.NotAWorktree;
    }
    return [...branchByWorktree].some(
      ([worktree, held]) => held === scratchBranch && worktree !== path,
    )
      ? WriterWorktreeRefusalReason.ScratchBranchHeldElsewhere
      : null;
  }

  #readRemoteHoldsHead(): Result<boolean, RemoteBranchUnreadableError> {
    const { branch, git, head } = this.#options;
    if (!git.fetchOrigin()) {
      return {
        error: new RemoteBranchUnreadableError({
          branch,
          detail: `git fetch ${OriginRemote} failed`,
        }),
      };
    }
    const ancestry = git.isAncestor({ ancestor: head, descendant: `${OriginRemote}/${branch}` });
    if (ancestry.error !== undefined) {
      return {
        error: new RemoteBranchUnreadableError({
          branch,
          cause: ancestry.error,
          detail: ancestry.error.message,
        }),
      };
    }
    return ancestry;
  }

  /**
   * Reads a writer's worktree, refusing `main` or the pull request's branch as the scratch branch,
   * the command's own checkout, a path outside the primary checkout's `.claude/worktrees/`, a path
   * git lists no worktree at, and a scratch branch another worktree holds.
   */
  public static read(
    options: WriterWorktreeReadOptions,
  ): Result<WriterWorktree, WriterWorktreeRefusedError> {
    const located = { ...options, path: realPathOf(options.path) };
    const refusal = WriterWorktree.refusalOf(located);
    if (refusal !== null) {
      return {
        error: new WriterWorktreeRefusedError({
          branch: located.branch,
          path: located.path,
          reason: refusal,
          scratchBranch: located.scratchBranch,
        }),
      };
    }
    return { data: new WriterWorktree(located) };
  }

  /**
   * Removes the worktree and then deletes the scratch branch, and keeps both where origin does not
   * hold the writer's head or the worktree's own HEAD, or where either cannot be read.
   *
   * The writer commits on a detached HEAD, and git removes a worktree whose commits nothing else
   * holds, so a commit made after the head the writer reported would be lost with it.
   */
  public release(): Result<true, WriterWorktreeKeptError> {
    const { branch, git, head, path, scratchBranch } = this.#options;
    const identity = { branch, head, path, scratchBranch };
    const holdsHead = this.remoteHoldsHead;
    if (holdsHead.error !== undefined) {
      return {
        error: new WriterWorktreeKeptError({
          ...identity,
          cause: holdsHead.error,
          detail: holdsHead.error.message,
          reason: WriterWorktreeKeptReason.RemoteUnreadable,
        }),
      };
    }
    if (!holdsHead.data) {
      return {
        error: new WriterWorktreeKeptError({
          ...identity,
          reason: WriterWorktreeKeptReason.HeadNotOnRemote,
          rescue: this.#rescue.rescueHead(path, branch),
        }),
      };
    }
    const worktreeHead = git.getHeadAt(path);
    if (worktreeHead.error !== undefined) {
      return {
        error: new WriterWorktreeKeptError({
          ...identity,
          cause: worktreeHead.error,
          detail: worktreeHead.error.message,
          reason: WriterWorktreeKeptReason.WorktreeHeadUnreadable,
        }),
      };
    }
    const holdsWorktreeHead = git.isAncestor({
      ancestor: worktreeHead.data,
      descendant: `${OriginRemote}/${branch}`,
    });
    if (holdsWorktreeHead.error !== undefined) {
      return {
        error: new WriterWorktreeKeptError({
          ...identity,
          cause: holdsWorktreeHead.error,
          detail: holdsWorktreeHead.error.message,
          reason: WriterWorktreeKeptReason.RemoteUnreadable,
        }),
      };
    }
    if (!holdsWorktreeHead.data) {
      return {
        error: new WriterWorktreeKeptError({
          ...identity,
          reason: WriterWorktreeKeptReason.WorktreeHeadNotOnRemote,
          rescue: this.#rescue.rescueHead(path, branch),
        }),
      };
    }
    const removal = git.removeWorktree(path);
    if (removal.error !== undefined) {
      return {
        error: new WriterWorktreeKeptError({
          ...identity,
          cause: removal.error,
          detail: removal.error.message,
          reason: WriterWorktreeKeptReason.RemovalFailed,
        }),
      };
    }
    const deletion = git.deleteBranch(scratchBranch);
    if (deletion.error !== undefined) {
      return {
        error: new WriterWorktreeKeptError({
          ...identity,
          cause: deletion.error,
          detail: deletion.error.message,
          reason: WriterWorktreeKeptReason.BranchDeletionFailed,
        }),
      };
    }
    return deletion;
  }
}
