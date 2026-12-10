import type { Result } from '@tooling/lib/errors';

import type {
  HeadRescueResult,
  IWorktreeRescueGit,
  PushUnpushedResult,
  RemoteRef,
  RescueFailed,
  SnapshotResult,
  WorktreeRescueOptions,
} from './types.mts';

import { OriginRemote } from '../claude/sessions/constants.mts';

import {
  HeadsRefPrefix,
  PushRefOutcome,
  RescueOutcomeKind,
  RescueRefPrefix,
  RescueShortShaLength,
  WorktreeRescueStep,
} from './constants.mts';
import { WorktreeRescueFailedError } from './errors.mts';

/**
 * Preserves a worktree's work on origin: pushes its unpushed commits to its branch, and pushes its
 * head or a snapshot of its uncommitted work to a rescue ref.
 */
export class WorktreeRescue {
  readonly #git: IWorktreeRescueGit;
  readonly #stamp: () => string;

  private constructor({ git, stamp }: WorktreeRescueOptions) {
    this.#git = git;
    this.#stamp = stamp;
  }

  private static failed(step: WorktreeRescueStep, error: Error): RescueFailed {
    return {
      error: new WorktreeRescueFailedError({ detail: error.message, step }),
      kind: RescueOutcomeKind.Failed,
    };
  }

  #pushToRescueRef(branch: string, commit: string): HeadRescueResult {
    const ref = this.#rescueRefOf(branch, commit);
    const pushed = this.#git.pushRef({ destination: ref, remote: OriginRemote, source: commit });
    if (pushed.error !== undefined) {
      return WorktreeRescue.failed(WorktreeRescueStep.Push, pushed.error);
    }
    switch (pushed.data) {
      case PushRefOutcome.Pushed:
        return { commit, kind: RescueOutcomeKind.Snapshot, ref };
      case PushRefOutcome.Rejected:
        return WorktreeRescue.failed(
          WorktreeRescueStep.Push,
          new Error(`the rescue ref ${ref} already exists on ${OriginRemote}`),
        );
    }
  }

  #rescueRefOf(branch: string, commit: string): string {
    return `${RescueRefPrefix}${branch}/${this.#stamp()}-` + commit.slice(0, RescueShortShaLength);
  }

  public static of(options: WorktreeRescueOptions): WorktreeRescue {
    return new WorktreeRescue(options);
  }

  /**
   * Lists the rescue refs on origin, those of one branch where it is given.
   */
  public list(branch?: string): Result<readonly RemoteRef[], WorktreeRescueFailedError> {
    const listed = this.#git.listRemoteRefs({
      prefix: branch === undefined ? RescueRefPrefix : `${RescueRefPrefix}${branch}/`,
      remote: OriginRemote,
    });
    if (listed.error !== undefined) {
      return {
        error: new WorktreeRescueFailedError({
          detail: listed.error.message,
          step: WorktreeRescueStep.List,
        }),
      };
    }
    return listed;
  }

  /**
   * Pushes the commits a worktree holds that its branch on origin lacks.
   *
   * The push is a plain fast-forward and never forced, so another writer's commits on the branch
   * cannot be overwritten.
   *
   * The result carries the branch's head on origin before the push, read by a remote ref listing
   * and not from the local remote-tracking ref, which can be stale. A failed listing is a failure
   * at the list step.
   */
  public pushUnpushed(worktreeDir: string, branch: string): PushUnpushedResult {
    const head = this.#git.getHeadAt(worktreeDir);
    if (head.error !== undefined) {
      return WorktreeRescue.failed(WorktreeRescueStep.Head, head.error);
    }
    const onRemote = this.#git.isAncestor({
      ancestor: head.data,
      descendant: `${OriginRemote}/${branch}`,
    });
    if (onRemote.error === undefined && onRemote.data) {
      return { kind: RescueOutcomeKind.NothingToPush };
    }
    const destination = `${HeadsRefPrefix}${branch}`;
    const remoteRefs = this.#git.listRemoteRefs({ prefix: destination, remote: OriginRemote });
    if (remoteRefs.error !== undefined) {
      return WorktreeRescue.failed(WorktreeRescueStep.List, remoteRefs.error);
    }
    const oldHead = remoteRefs.data.find(({ ref }) => ref === destination)?.sha ?? null;
    const pushed = this.#git.pushRef({
      destination,
      remote: OriginRemote,
      source: head.data,
    });
    if (pushed.error !== undefined) {
      return WorktreeRescue.failed(WorktreeRescueStep.Push, pushed.error);
    }
    switch (pushed.data) {
      case PushRefOutcome.Pushed:
        return { head: head.data, kind: RescueOutcomeKind.Pushed, oldHead };
      case PushRefOutcome.Rejected:
        return { kind: RescueOutcomeKind.RejectedNonFastForward };
    }
  }

  /**
   * Pushes the commit a worktree has checked out to a new rescue ref of the branch on origin.
   */
  public rescueHead(worktreeDir: string, branch: string): HeadRescueResult {
    const head = this.#git.getHeadAt(worktreeDir);
    if (head.error !== undefined) {
      return WorktreeRescue.failed(WorktreeRescueStep.Head, head.error);
    }
    return this.#pushToRescueRef(branch, head.data);
  }

  /**
   * Pushes the uncommitted work of a worktree, untracked files included, to a new rescue ref of the
   * branch on origin, or reports that the worktree is clean.
   */
  public snapshot(worktreeDir: string, branch: string): SnapshotResult {
    const commit = this.#git.snapshotTreeAt(worktreeDir);
    if (commit.error !== undefined) {
      return WorktreeRescue.failed(WorktreeRescueStep.Snapshot, commit.error);
    }
    if (commit.data === null) {
      return { kind: RescueOutcomeKind.Clean };
    }
    return this.#pushToRescueRef(branch, commit.data);
  }
}
