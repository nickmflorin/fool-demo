import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

/**
 * Defines the input file the submit-review command could not use, and why.
 */
export interface SubmitReviewInputErrorConfig extends ToolingErrorConfig {
  readonly detail: string;
  readonly path: string;
}

/**
 * An extension of {@link ToolingError} that reports an input file the submit-review command could
 * not read or parse.
 */
export class SubmitReviewInputError extends ToolingError<SubmitReviewInputErrorConfig> {
  protected describe(): string {
    return `${this.config.path} could not be used: ${this.config.detail}`;
  }
}
