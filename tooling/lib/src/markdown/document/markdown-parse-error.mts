import type { MarkdownParseCode } from './constants.mts';
import type { MarkdownParseErrorConfig, MarkdownPathSegment } from './types.mts';

import { ToolingError } from '../../errors/index.mts';

/**
 * An extension of {@link ToolingError} that reports a markdown document using a construct the
 * reader does not support, or being malformed.
 *
 * The path locates the fault as `['lines', lineIndex]` and is never prose.
 */
export class MarkdownParseError extends ToolingError<MarkdownParseErrorConfig> {
  public get code(): MarkdownParseCode {
    return this.config.code;
  }

  public get path(): readonly MarkdownPathSegment[] {
    return this.config.path;
  }

  protected describe(): string {
    return `The markdown has a ${this.config.code} construct at ${this.config.path.join('.')}.`;
  }
}
