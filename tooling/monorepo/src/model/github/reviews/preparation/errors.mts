import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

/**
 * Defines what a {@link ReviewPreparationError} reports.
 */
export interface ReviewPreparationErrorConfig extends ToolingErrorConfig {
  /**
   * The failure of the read, whose message the error's own message ends with.
   */
  readonly cause: Error;
  /**
   * The description of the read that failed.
   */
  readonly detail: string;
}

/**
 * An extension of {@link ToolingError} that reports a read a review's preparation could not
 * complete.
 */
export class ReviewPreparationError extends ToolingError<ReviewPreparationErrorConfig> {
  protected describe(): string {
    return `${this.config.detail}: ${this.config.cause.message}`;
  }
}
