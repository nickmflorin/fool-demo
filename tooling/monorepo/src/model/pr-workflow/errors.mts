import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { AttentionObligationFailureReason } from './constants.mts';

/**
 * Defines the branch and the session whose attention obligations failed, and the grounds.
 */
export interface AttentionObligationsFailedErrorConfig extends ToolingErrorConfig {
  readonly branch: string;
  readonly reason: AttentionObligationFailureReason;
  readonly sessionId: string;
}

/**
 * An extension of {@link ToolingError} that reports a failure to read or change one session's
 * attention obligations on a branch.
 */
export class AttentionObligationsFailedError extends ToolingError<AttentionObligationsFailedErrorConfig> {
  protected describe(): string {
    return (
      `The attention obligations of ${this.config.branch} failed for ${this.config.sessionId}: ` +
      `${this.config.reason}.`
    );
  }
}
