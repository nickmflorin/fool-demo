import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

/**
 * Defines the details a {@link MermaidClassConflictError} is raised with.
 */
export interface MermaidClassConflictErrorConfig extends ToolingErrorConfig {
  readonly className: string;
  readonly definitions: readonly [string, string];
}

/**
 * Thrown when the nodes of one graph carry two Mermaid classes of the same name with different
 * definitions.
 */
export class MermaidClassConflictError extends ToolingError<MermaidClassConflictErrorConfig> {
  public get className(): string {
    return this.config.className;
  }

  public get definitions(): readonly [string, string] {
    return this.config.definitions;
  }

  protected describe(): string {
    return [
      `The Mermaid class "${this.config.className}" has two definitions:`,
      `"${this.config.definitions[0]}" and "${this.config.definitions[1]}".`,
    ].join(' ');
  }
}
