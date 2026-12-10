import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

export interface ComposeReviewFileErrorConfig extends ToolingErrorConfig {
  /**
   * The reason the file could not be used.
   */
  readonly detail: string;
  /**
   * The part file or output file that could not be used.
   */
  readonly path: string;
}

/**
 * Thrown when a part file or the output file cannot be read, parsed or written.
 */
export class ComposeReviewFileError extends ToolingError<ComposeReviewFileErrorConfig> {
  protected describe(): string {
    return `${this.config.path} could not be used: ${this.config.detail}`;
  }
}
