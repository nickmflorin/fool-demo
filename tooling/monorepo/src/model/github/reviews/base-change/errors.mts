import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

/**
 * Defines what a {@link ReviewBaseChangeError} is raised with.
 */
export interface ReviewBaseChangeErrorConfig extends ToolingErrorConfig {
  /**
   * The sentence naming the question git could not answer.
   */
  readonly detail: string;
}

/**
 * An extension of {@link ToolingError} that reports git failing to answer a question a review's
 * base change asks.
 */
export class ReviewBaseChangeError extends ToolingError<ReviewBaseChangeErrorConfig> {
  protected describe(): string {
    return this.config.detail;
  }
}
