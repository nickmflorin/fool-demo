import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

export interface PlanFactsErrorConfig extends ToolingErrorConfig {
  readonly detail: string;
}

/**
 * Reports a plan's facts that could not be collected from git and GitHub, or parsed from a stored
 * facts file.
 */
export class PlanFactsError extends ToolingError<PlanFactsErrorConfig> {
  protected describe(): string {
    return `The plan facts could not be read: ${this.config.detail}`;
  }
}

export interface PlanLandingsErrorConfig extends ToolingErrorConfig {
  readonly detail: string;
}

/**
 * Reports a failed read of git or GitHub that leaves unknown which pull requests landed on the
 * base.
 */
export class PlanLandingsError extends ToolingError<PlanLandingsErrorConfig> {
  protected describe(): string {
    return `The pull requests landed on the base could not be read: ${this.config.detail}`;
  }
}
