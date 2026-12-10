import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { BranchCoordinationFailureReason } from './constants.mts';

/**
 * Defines the branch, the session and the reason a {@link BranchCoordinationFailedError} reports.
 */
export interface BranchCoordinationFailedErrorConfig extends ToolingErrorConfig {
  readonly branch: string;
  readonly reason: BranchCoordinationFailureReason;
  readonly sessionId: string;
}

/**
 * An extension of {@link ToolingError} that reports a record or a read of a branch's coordination
 * that failed.
 */
export class BranchCoordinationFailedError extends ToolingError<BranchCoordinationFailedErrorConfig> {
  protected describe(): string {
    return (
      `The coordination of ${this.config.branch} failed for ${this.config.sessionId}: ` +
      `${this.config.reason}.`
    );
  }
}
