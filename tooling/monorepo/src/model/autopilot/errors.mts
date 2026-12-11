// <--- DEMO ONLY ---> autopilot: answers AskUserQuestion during an unattended run
import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

/**
 * Defines the file an {@link AutopilotStateError} reports.
 */
export interface AutopilotStateErrorConfig extends ToolingErrorConfig {
  readonly path: string;
}

/**
 * An extension of {@link ToolingError} that reports a session's autopilot state that could not be
 * written.
 */
export class AutopilotStateError extends ToolingError<AutopilotStateErrorConfig> {
  protected describe(): string {
    return `The autopilot state at ${this.config.path} could not be written.`;
  }
}
