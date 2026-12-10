import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

/**
 * Defines what a {@link MigrationError} reports about the manifest it could not migrate.
 */
export interface MigrationErrorConfig extends ToolingErrorConfig {
  readonly pullRequest: null | number;
  readonly reason: string;
}

/**
 * An extension of {@link ToolingError} that reports a version 1 review manifest that cannot be
 * migrated to a ledger record.
 */
export class MigrationError extends ToolingError<MigrationErrorConfig> {
  protected describe(): string {
    const subject =
      this.config.pullRequest === null
        ? 'The version 1 review manifest'
        : `The version 1 review manifest for pull request ${this.config.pullRequest}`;
    return `${subject} cannot be migrated: ${this.config.reason}`;
  }
}
