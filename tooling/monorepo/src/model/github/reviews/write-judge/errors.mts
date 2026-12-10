import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

/**
 * Defines what a failure to capture a refused write reports.
 */
export interface CaptureWriteErrorConfig extends ToolingErrorConfig {
  readonly directory: string;
}

/**
 * Reports that a refused write could not be captured in the session's capture directory.
 */
export class CaptureWriteError extends ToolingError<CaptureWriteErrorConfig> {
  public get directory(): string {
    return this.config.directory;
  }

  protected describe(): string {
    const { cause, directory } = this.config;
    return `The refused write could not be captured under ${directory}: ${String(cause)}`;
  }
}
