import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

/**
 * Defines what a {@link ClassificationOutputError} reports: the file and why it was not written.
 */
export interface ClassificationOutputErrorConfig extends ToolingErrorConfig {
  readonly detail: string;
  readonly path: string;
}

/**
 * Reports a classification file the script could not write.
 */
export class ClassificationOutputError extends ToolingError<ClassificationOutputErrorConfig> {
  protected describe(): string {
    return `${this.config.path} could not be written: ${this.config.detail}`;
  }
}
