import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { RunRecordingFailureReason } from './constants.mts';

/**
 * Defines the file and the reason a {@link RunRecordingError} reports.
 */
export interface RunRecordingErrorConfig extends ToolingErrorConfig {
  readonly path: string;
  readonly reason: RunRecordingFailureReason;
}

/**
 * An extension of {@link ToolingError} that reports a write to a run's recording that failed.
 */
export class RunRecordingError extends ToolingError<RunRecordingErrorConfig> {
  protected describe(): string {
    return `The run recording at ${this.config.path} was not written: ${this.config.reason}.`;
  }
}
