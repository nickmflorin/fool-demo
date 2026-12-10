import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

/**
 * Defines the paths a file classification was asked to narrow to and does not hold.
 */
export interface UnclassifiedPathsErrorConfig extends ToolingErrorConfig {
  readonly paths: readonly string[];
}

/**
 * Defines the head a review passes record was made at and the head it was read against.
 */
export interface StaleReviewPassesErrorConfig extends ToolingErrorConfig {
  readonly expectedHead: string;
  readonly recordedHead: string;
}

/**
 * Returned when a review passes record was made at a head other than the one it is read against.
 */
export class StaleReviewPassesError extends ToolingError<StaleReviewPassesErrorConfig> {
  public get expectedHead(): string {
    return this.config.expectedHead;
  }

  public get recordedHead(): string {
    return this.config.recordedHead;
  }

  protected describe(): string {
    return `The review passes were recorded at ${this.recordedHead}, not at ${this.expectedHead}`;
  }
}

/**
 * Thrown when a classification is narrowed to paths it does not hold.
 */
export class UnclassifiedPathsError extends ToolingError<UnclassifiedPathsErrorConfig> {
  public get paths(): readonly string[] {
    return this.config.paths;
  }

  protected describe(): string {
    return `The classification holds no file at these paths: ${this.paths.join(', ')}`;
  }
}
