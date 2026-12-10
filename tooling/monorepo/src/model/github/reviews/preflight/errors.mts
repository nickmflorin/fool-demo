import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { PreflightRead } from './constants.mts';

/**
 * Defines the pull request and the part of its state that a {@link PreflightReadError} reports.
 */
export interface PreflightReadErrorConfig extends ToolingErrorConfig {
  readonly pullRequest: number;
  readonly read: PreflightRead;
}

/**
 * Thrown when a review preflight cannot read part of a pull request's state from GitHub.
 */
export class PreflightReadError extends ToolingError<PreflightReadErrorConfig> {
  public get read(): PreflightRead {
    return this.config.read;
  }

  protected describe(): string {
    return (
      `The review preflight stopped, because the ${this.config.read} of pull request ` +
      `#${this.config.pullRequest} could not be read.`
    );
  }
}
