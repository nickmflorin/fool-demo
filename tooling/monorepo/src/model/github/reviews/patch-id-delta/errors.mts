import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

/**
 * Defines what a failure to read a pull request's patch ids reports.
 */
export interface PatchIdReadErrorConfig extends ToolingErrorConfig {
  readonly detail: string;
}

/**
 * Reports that git could not produce a pull request's merge base or patch ids.
 */
export class PatchIdReadError extends ToolingError<PatchIdReadErrorConfig> {
  public get detail(): string {
    return this.config.detail;
  }

  protected describe(): string {
    return `Could not read the pull request's patch ids: ${this.config.detail}`;
  }
}
