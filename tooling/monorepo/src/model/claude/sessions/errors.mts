import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { ClaimReleaseFailureReason, LiveSessionsUnreadableReason } from './constants.mts';

/**
 * Defines why the output of `claude agents --json` could not be read.
 */
export interface LiveSessionsUnreadableErrorConfig extends ToolingErrorConfig {
  /**
   * The number of entries that did not match the expected shape, given where an entry is malformed.
   */
  readonly malformedEntryCount?: number;
  readonly reason: LiveSessionsUnreadableReason;
}

/**
 * An extension of {@link ToolingError} that reports output of `claude agents --json` that could not
 * be read as the live sessions.
 */
export class LiveSessionsUnreadableError extends ToolingError<LiveSessionsUnreadableErrorConfig> {
  protected describe(): string {
    const opening = `The live Claude Code sessions could not be read: ${this.config.reason}`;
    return this.config.malformedEntryCount === undefined
      ? `${opening}.`
      : `${opening} (${this.config.malformedEntryCount} entries).`;
  }
}

/**
 * Defines why a claim release was not recorded, and for which session.
 */
export interface ClaimReleaseFailedErrorConfig extends ToolingErrorConfig {
  readonly reason: ClaimReleaseFailureReason;
  readonly sessionId: string;
}

/**
 * An extension of {@link ToolingError} that reports a claim release that could not be recorded.
 */
export class ClaimReleaseFailedError extends ToolingError<ClaimReleaseFailedErrorConfig> {
  protected describe(): string {
    return `The claim release of ${this.config.sessionId} was not recorded: ${this.config.reason}.`;
  }
}
