import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { PullRequestStatusBoardFailureReason } from './constants.mts';

import { PullRequestStatusBoardFailureDescriptions } from './constants.mts';

/**
 * Defines the failure and the session a {@link PullRequestStatusBoardError} reports.
 *
 * @template Reason The failure reasons the error can carry.
 */
export interface PullRequestStatusBoardErrorConfig<
  Reason extends PullRequestStatusBoardFailureReason = PullRequestStatusBoardFailureReason,
> extends ToolingErrorConfig {
  readonly reason: Reason;
  readonly sessionId: string;
}

/**
 * An extension of {@link ToolingError} that reports a session's pull request status file that
 * could not be named, read or written, with the reason as a code.
 */
export class PullRequestStatusBoardError<
  Reason extends PullRequestStatusBoardFailureReason = PullRequestStatusBoardFailureReason,
> extends ToolingError<PullRequestStatusBoardErrorConfig<Reason>> {
  /**
   * The code of the reason the file could not be named, read or written.
   */
  public get reason(): Reason {
    return this.config.reason;
  }

  protected describe(): string {
    return PullRequestStatusBoardFailureDescriptions[this.config.reason](this.config.sessionId);
  }
}
