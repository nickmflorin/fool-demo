import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

export interface PlanVerdictsErrorConfig extends ToolingErrorConfig {
  readonly detail: string;
  readonly fileIndex: number;
}

export interface PlanAnalysisErrorConfig extends ToolingErrorConfig {
  readonly detail: string;
}

/**
 * Reports an analysis verdict file that is not JSON, does not match its schema, or names an item,
 * a page or a number its brief does not list.
 */
export class PlanAnalysisError extends ToolingError<PlanAnalysisErrorConfig> {
  public get detail(): string {
    return this.config.detail;
  }

  protected describe(): string {
    return `The plan analysis verdict is invalid: ${this.config.detail}`;
  }
}

export interface PlanRunErrorConfig extends ToolingErrorConfig {
  readonly detail: string;
}

/**
 * Reports a run record that is not JSON or does not match its schema.
 */
export class PlanRunError extends ToolingError<PlanRunErrorConfig> {
  protected describe(): string {
    return `The plan run record could not be read: ${this.config.detail}`;
  }
}

/**
 * Reports an agent's output file that is not JSON or does not match its schema.
 */
export class PlanVerdictsError extends ToolingError<PlanVerdictsErrorConfig> {
  public get detail(): string {
    return this.config.detail;
  }

  public get fileIndex(): number {
    return this.config.fileIndex;
  }

  protected describe(): string {
    return `Verdict file ${this.config.fileIndex + 1} is invalid: ${this.config.detail}`;
  }
}
