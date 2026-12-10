import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { HeadRescueResult } from './types.mts';

import { OriginRemote } from '../claude/sessions/constants.mts';

import {
  RescueOutcomeKind,
  ScratchWorktreeStep,
  WorktreeRescueStep,
  WriterWorktreeKeptReason,
  WriterWorktreeRefusalReason,
} from './constants.mts';

/**
 * Defines the step a rescue failed at and git's detail of the failure.
 */
export interface WorktreeRescueFailedErrorConfig extends ToolingErrorConfig {
  readonly detail: string;
  readonly step: WorktreeRescueStep;
}

/**
 * An extension of {@link ToolingError} that reports a rescue of a worktree's work that failed at
 * one step.
 */
export class WorktreeRescueFailedError extends ToolingError<WorktreeRescueFailedErrorConfig> {
  protected describe(): string {
    switch (this.config.step) {
      case WorktreeRescueStep.Head:
        return `the head of the worktree could not be read: ${this.config.detail}`;
      case WorktreeRescueStep.List:
        return `the rescue refs could not be listed: ${this.config.detail}`;
      case WorktreeRescueStep.Push:
        return `the push to ${OriginRemote} failed: ${this.config.detail}`;
      case WorktreeRescueStep.Snapshot:
        return `the worktree could not be snapshotted: ${this.config.detail}`;
    }
  }
}

/**
 * Defines the worktree, the branch and git's detail a {@link WorktreeResetFailedError} reports.
 */
export interface WorktreeResetFailedErrorConfig extends ToolingErrorConfig {
  readonly branch: string;
  readonly detail: string;
  readonly worktree: string;
}

/**
 * An extension of {@link ToolingError} that reports a reset of a branch's worktree to origin's copy
 * that git refused.
 */
export class WorktreeResetFailedError extends ToolingError<WorktreeResetFailedErrorConfig> {
  protected describe(): string {
    return (
      `the reset of ${this.config.worktree} to ${OriginRemote}/${this.config.branch} failed: ` +
      `${this.config.detail}`
    );
  }
}

/**
 * Defines the step and the failure's detail a {@link ScratchWorktreeFailedError} reports.
 */
export interface ScratchWorktreeFailedErrorConfig extends ToolingErrorConfig {
  readonly detail: string;
  readonly step: ScratchWorktreeStep;
}

/**
 * An extension of {@link ToolingError} that reports a scratch worktree that could not be made or
 * removed.
 */
export class ScratchWorktreeFailedError extends ToolingError<ScratchWorktreeFailedErrorConfig> {
  protected describe(): string {
    switch (this.config.step) {
      case ScratchWorktreeStep.Make:
        return `the scratch worktree could not be made: ${this.config.detail}`;
      case ScratchWorktreeStep.Remove:
        return `the scratch worktree could not be removed: ${this.config.detail}`;
    }
  }
}

/**
 * Defines the branch a {@link RemoteBranchUnreadableError} reports.
 */
export interface RemoteBranchUnreadableErrorConfig extends ToolingErrorConfig {
  readonly branch: string;
  readonly detail: string;
}

/**
 * An extension of {@link ToolingError} that reports origin's copy of a branch that git could not
 * read.
 */
export class RemoteBranchUnreadableError extends ToolingError<RemoteBranchUnreadableErrorConfig> {
  protected describe(): string {
    return `git could not read ${OriginRemote}/${this.config.branch}: ${this.config.detail}`;
  }
}

/**
 * Defines the worktree, the branches and the reason a {@link WriterWorktreeRefusedError} reports.
 */
export interface WriterWorktreeRefusedErrorConfig extends ToolingErrorConfig {
  readonly branch: string;
  readonly path: string;
  readonly reason: WriterWorktreeRefusalReason;
  readonly scratchBranch: string;
}

/**
 * An extension of {@link ToolingError} that reports a writer's worktree or scratch branch refused
 * before anything was removed.
 */
export class WriterWorktreeRefusedError extends ToolingError<WriterWorktreeRefusedErrorConfig> {
  protected describe(): string {
    switch (this.config.reason) {
      case WriterWorktreeRefusalReason.NotAWorktree:
        return `refused ${this.config.path}: git lists no worktree there`;
      case WriterWorktreeRefusalReason.OutsideManagedWorktrees:
        return (
          `refused ${this.config.path}: it is not under the primary checkout's ` +
          '.claude/worktrees/'
        );
      case WriterWorktreeRefusalReason.OwnCheckout:
        return `refused ${this.config.path}: it is the checkout this command runs from`;
      case WriterWorktreeRefusalReason.ProtectedBranch:
        return (
          `refused scratch branch ${this.config.scratchBranch}: it is main or the pull ` +
          `request's own branch ${this.config.branch}`
        );
      case WriterWorktreeRefusalReason.ScratchBranchHeldElsewhere:
        return `refused scratch branch ${this.config.scratchBranch}: another worktree holds it`;
    }
  }
}

interface WriterWorktreeKeptErrorConfigBase extends ToolingErrorConfig {
  readonly branch: string;
  readonly head: string;
  readonly path: string;
  readonly scratchBranch: string;
}

interface HeadNotOnRemoteConfig extends WriterWorktreeKeptErrorConfigBase {
  readonly detail?: never;
  readonly reason:
    | typeof WriterWorktreeKeptReason.HeadNotOnRemote
    | typeof WriterWorktreeKeptReason.WorktreeHeadNotOnRemote;
  readonly rescue: HeadRescueResult;
}

interface FailedGitCallConfig extends WriterWorktreeKeptErrorConfigBase {
  readonly detail: string;
  readonly reason: Exclude<
    WriterWorktreeKeptReason,
    | typeof WriterWorktreeKeptReason.HeadNotOnRemote
    | typeof WriterWorktreeKeptReason.WorktreeHeadNotOnRemote
  >;
}

/**
 * Defines the worktree, the branches, the head and the reason a {@link WriterWorktreeKeptError}
 * reports, with git's detail wherever a git call failed.
 */
export type WriterWorktreeKeptErrorConfig = FailedGitCallConfig | HeadNotOnRemoteConfig;

/**
 * An extension of {@link ToolingError} that reports a release that kept a writer's worktree or its
 * scratch branch.
 */
export class WriterWorktreeKeptError extends ToolingError<WriterWorktreeKeptErrorConfig> {
  private static rescueLineOf(rescue: HeadRescueResult): string {
    switch (rescue.kind) {
      case RescueOutcomeKind.Failed:
        return `; its commits could not be rescued: ${rescue.error.message}`;
      case RescueOutcomeKind.Snapshot:
        return `; its commits are saved on ${OriginRemote} as ${rescue.ref}`;
    }
  }

  protected describe(): string {
    const kept =
      `kept the writer's worktree ${this.config.path} and its scratch branch ` +
      `${this.config.scratchBranch}`;
    switch (this.config.reason) {
      case WriterWorktreeKeptReason.BranchDeletionFailed:
        return (
          `removed the writer's worktree ${this.config.path} but kept its scratch branch ` +
          `${this.config.scratchBranch}: ${this.config.detail}`
        );
      case WriterWorktreeKeptReason.HeadNotOnRemote:
        return (
          `${kept}: ${OriginRemote}/${this.config.branch} does not hold the writer's head ` +
          `${this.config.head}${WriterWorktreeKeptError.rescueLineOf(this.config.rescue)}`
        );
      case WriterWorktreeKeptReason.RemoteUnreadable:
        return `${kept}: ${this.config.detail}`;
      case WriterWorktreeKeptReason.RemovalFailed:
        return `${kept}: git refused to remove the worktree: ${this.config.detail}`;
      case WriterWorktreeKeptReason.WorktreeHeadNotOnRemote:
        return (
          `${kept}: ${OriginRemote}/${this.config.branch} does not hold the HEAD of the ` +
          "writer's worktree, so a commit there would be lost" +
          WriterWorktreeKeptError.rescueLineOf(this.config.rescue)
        );
      case WriterWorktreeKeptReason.WorktreeHeadUnreadable:
        return (
          `${kept}: the HEAD of the writer's worktree could not be read: ` + `${this.config.detail}`
        );
    }
  }
}
