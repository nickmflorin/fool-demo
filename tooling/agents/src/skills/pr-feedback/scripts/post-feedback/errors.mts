import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

export interface PostFeedbackUnreadableBodyErrorConfig extends ToolingErrorConfig {
  /**
   * The `--body-file` or `--batch-file` value whose file could not be read.
   */
  readonly path: string;
}

/**
 * Defines the configuration of a {@link PostFeedbackInvalidBatchError}.
 */
export interface PostFeedbackInvalidBatchErrorConfig extends ToolingErrorConfig {
  readonly detail: string;
}

/**
 * An extension of {@link ToolingError} that reports a `--batch-file` that is not JSON or does not
 * match {@link ReplyBatchFileSchema}.
 */
export class PostFeedbackInvalidBatchError extends ToolingError<PostFeedbackInvalidBatchErrorConfig> {
  protected describe(): string {
    return `The reply batch is invalid: ${this.config.detail}`;
  }
}

/**
 * An extension of {@link ToolingError} that reports a `--body-file` or `--batch-file` that is
 * missing or unreadable.
 */
export class PostFeedbackUnreadableBodyError extends ToolingError<PostFeedbackUnreadableBodyErrorConfig> {
  protected describe(): string {
    return `The comment body could not be read from ${this.config.path}.`;
  }
}
