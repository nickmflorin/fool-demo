import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import { ReviewInvocationFailure } from './constants.mts';

/**
 * Defines the failure a {@link ReviewInvocationError} reports and the flags it concerns.
 */
export interface ReviewInvocationErrorConfig extends ToolingErrorConfig {
  readonly failure: ReviewInvocationFailure;
  readonly flags: readonly string[];
}

const ReviewInvocationFailureMessages = {
  [ReviewInvocationFailure.CommentOnPeer]:
    "A comment event is only the self-review of the viewer's own pull request",
  [ReviewInvocationFailure.OnlyConflict]: 'The flags given contradict what --only sets',
  [ReviewInvocationFailure.SubmitOnDraft]:
    'A review of a draft pull request stays pending, so it never submits',
  [ReviewInvocationFailure.VerdictOnOwn]:
    "GitHub refuses an approval or a request for changes on the viewer's own pull request",
} as const satisfies Record<ReviewInvocationFailure, string>;

/**
 * An extension of {@link ToolingError} that reports why a review invocation was refused.
 */
export class ReviewInvocationError extends ToolingError<ReviewInvocationErrorConfig> {
  public get failure(): ReviewInvocationFailure {
    return this.config.failure;
  }

  public get flags(): readonly string[] {
    return this.config.flags;
  }

  protected describe(): string {
    return `${ReviewInvocationFailureMessages[this.failure]}: ${this.flags.join(' ')}`;
  }
}
