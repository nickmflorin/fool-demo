import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

/**
 * Defines what a {@link ReReviewsDocumentFileError} reports.
 */
export interface ReReviewsDocumentFileErrorConfig extends ToolingErrorConfig {
  /**
   * The reason the write failed.
   */
  readonly detail: string;
  /**
   * The path of the document as the command line gave it.
   */
  readonly path: string;
}

/**
 * Thrown when the re-review survey's document cannot be written.
 */
export class ReReviewsDocumentFileError extends ToolingError<ReReviewsDocumentFileErrorConfig> {
  protected describe(): string {
    return `${this.config.path} could not be written: ${this.config.detail}`;
  }
}
