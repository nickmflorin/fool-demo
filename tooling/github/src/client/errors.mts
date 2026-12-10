import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

/**
 * Defines the two revisions a failed trial merge combined.
 */
export interface TrialMergeErrorConfig extends ToolingErrorConfig {
  readonly base: string;
  readonly head: string;
}

/**
 * Thrown when git cannot trial-merge two revisions, for a reason other than conflicts.
 */
export class TrialMergeError extends ToolingError<TrialMergeErrorConfig> {
  protected describe(): string {
    return `Could not trial-merge ${this.config.head} onto ${this.config.base}.`;
  }
}
