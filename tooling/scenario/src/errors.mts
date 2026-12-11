import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

export interface ScenarioErrorConfig extends ToolingErrorConfig {
  readonly detail: string;
}

/**
 * Reports a scenario command that cannot go on: a missing precondition, or a step GitHub or git
 * refused.
 */
export class ScenarioError extends ToolingError<ScenarioErrorConfig> {
  protected describe(): string {
    return this.config.detail;
  }
}
