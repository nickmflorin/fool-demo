import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

export interface PlanReadErrorConfig extends ToolingErrorConfig {
  readonly path: string;
}

/**
 * Reports a plan that has no pages, or whose paths could not be listed or one of whose pages could
 * not be read.
 */
export class PlanReadError extends ToolingError<PlanReadErrorConfig> {
  protected describe(): string {
    return `The plan at ${this.config.path} could not be read`;
  }
}

/**
 * Defines the plan and the page filters a {@link PlanSelectionError} names.
 */
export interface PlanSelectionErrorConfig extends ToolingErrorConfig {
  readonly filters: readonly string[];
  readonly path: string;
}

/**
 * Reports a set of page filters that selects no work page of a plan.
 */
export class PlanSelectionError extends ToolingError<PlanSelectionErrorConfig> {
  protected describe(): string {
    return (
      `The plan at ${this.config.path} has no work page matching the page filters ` +
      this.config.filters.join(', ')
    );
  }
}

export interface PlanScaffoldErrorConfig extends ToolingErrorConfig {
  readonly detail: string;
}

/**
 * Reports a scaffold request refused for its slug, its epoch or a destination that already
 * exists, or a template that could not be read.
 */
export class PlanScaffoldError extends ToolingError<PlanScaffoldErrorConfig> {
  protected describe(): string {
    return `The document could not be scaffolded: ${this.config.detail}`;
  }
}
