import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

/**
 * Defines the explanation of a malformed rebase-scope command line.
 */
export interface RebaseScopeArgumentsErrorConfig extends ToolingErrorConfig {
  readonly detail: string;
}

/**
 * Thrown when the rebase-scope command line is malformed or lacks a required revision.
 */
export class RebaseScopeArgumentsError extends ToolingError<RebaseScopeArgumentsErrorConfig> {
  protected describe(): string {
    return this.config.detail;
  }
}
