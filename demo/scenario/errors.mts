import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

export interface ScenarioErrorConfig extends ToolingErrorConfig {
  readonly detail: string;
  /**
   * What a person does about it, as one sentence.
   */
  readonly fix?: string;
}

/**
 * Reports a scenario command that cannot go on: a missing precondition, or a step GitHub or git
 * refused.
 */
export class ScenarioError extends ToolingError<ScenarioErrorConfig> {
  public get fix(): string | undefined {
    return this.config.fix;
  }

  protected describe(): string {
    return this.config.detail;
  }
}
