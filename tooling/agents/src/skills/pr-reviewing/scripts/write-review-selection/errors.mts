import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

export interface ReviewSelectionFileErrorConfig extends ToolingErrorConfig {
  /**
   * The reason the file could not be used.
   */
  readonly detail: string;
  /**
   * The changed-file list or selection file that could not be used.
   */
  readonly path: string;
}

/**
 * Thrown when the changed-file list cannot be read or the selection file cannot be written.
 */
export class ReviewSelectionFileError extends ToolingError<ReviewSelectionFileErrorConfig> {
  protected describe(): string {
    return `${this.config.path} could not be used: ${this.config.detail}`;
  }
}
