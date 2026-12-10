import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';
import type { MarkdownParseError } from '@tooling/lib/markdown';

/**
 * Defines what an {@link UnparsedPageError} is built from.
 */
export interface UnparsedPageErrorConfig extends ToolingErrorConfig {
  readonly cause: MarkdownParseError;
  readonly path: string;
}

/**
 * Reports a page whose markdown in the checkout cannot be parsed.
 */
export class UnparsedPageError extends ToolingError<UnparsedPageErrorConfig> {
  public get path(): string {
    return this.config.path;
  }

  protected describe(): string {
    return `${this.path}: cannot be parsed: ${this.config.cause.message}`;
  }
}
