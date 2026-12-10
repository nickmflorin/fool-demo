import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { z } from 'zod';

/**
 * Defines the configuration an {@link InvalidGraphError} is raised with.
 */
export interface InvalidGraphErrorConfig extends ToolingErrorConfig {
  readonly cause: z.ZodError;
}

/**
 * Thrown when a diagram's graph data fails its schema.
 */
export class InvalidGraphError extends ToolingError<InvalidGraphErrorConfig> {
  public get issues(): string[] {
    return this.config.cause.issues.map(issue =>
      issue.path.length === 0 ? issue.message : `${issue.path.join('.')}: ${issue.message}`,
    );
  }

  protected describe(): string {
    return `The graph is invalid: ${this.issues.join(' ')}`;
  }
}
