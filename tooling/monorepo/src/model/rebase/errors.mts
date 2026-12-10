import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

/**
 * Defines the path whose conflict has no mechanical resolution.
 */
export interface ResidueConflictErrorConfig extends ToolingErrorConfig {
  readonly path: string;
}

/**
 * Thrown when a mechanical resolution is asked of a conflict that has none.
 */
export class ResidueConflictError extends ToolingError<ResidueConflictErrorConfig> {
  protected describe(): string {
    return `The conflict in ${this.config.path} has no mechanical resolution.`;
  }
}

/**
 * Defines the explanation of a scope that could not be computed.
 */
export interface RebaseScopeErrorConfig extends ToolingErrorConfig {
  readonly detail: string;
}

/**
 * Thrown when git cannot compare two revisions or find a merge base for a scope verdict.
 */
export class RebaseScopeError extends ToolingError<RebaseScopeErrorConfig> {
  protected describe(): string {
    return this.config.detail;
  }
}

/**
 * Defines the explanation of dropped lockfile resolutions that could not be found.
 */
export interface DroppedResolutionsErrorConfig extends ToolingErrorConfig {
  readonly detail: string;
}

/**
 * Reports that the lockfile resolutions a rebase dropped could not be found, because the old head
 * shares no merge base with the new base or a lockfile could not be read.
 */
export class DroppedResolutionsError extends ToolingError<DroppedResolutionsErrorConfig> {
  protected describe(): string {
    return this.config.detail;
  }
}

/**
 * Defines the pull request, and the base, whose trial merge failed.
 */
export interface RebasePredictionErrorConfig extends ToolingErrorConfig {
  readonly onto: string;
  readonly pullRequest: number;
}

/**
 * Reports that the trial merge deciding how a pull request is rebased failed.
 */
export class RebasePredictionError extends ToolingError<RebasePredictionErrorConfig> {
  protected describe(): string {
    return (
      `The trial merge of #${this.config.pullRequest} onto ${this.config.onto} failed, so the ` +
      'rebase route could not be decided.'
    );
  }
}

/**
 * Defines the explanation of a branch that was not replayed and pushed.
 */
export interface BranchReplayErrorConfig extends ToolingErrorConfig {
  readonly detail: string;
}

/**
 * Reports that a pull request's branch was not replayed onto its base and pushed.
 */
export class BranchReplayError extends ToolingError<BranchReplayErrorConfig> {
  protected describe(): string {
    return this.config.detail;
  }
}
