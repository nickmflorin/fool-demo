import type { OnlyConflictContext } from './types.mts';
import type { Check } from '../../../rules/review-engine.mts';

import {
  CodeReviewSource,
  ReviewLensMode,
} from '../../../../config/pull-requests/review-invocation.mts';

/**
 * Defines the reasons a review invocation is refused.
 */
export const ReviewInvocationFailure = Object.freeze({
  CommentOnPeer: 'comment-on-peer',
  OnlyConflict: 'only-conflict',
  /**
   * A submitted post asked of a draft pull request, whose review stays pending in every mode,
   * because nothing submits on a draft.
   */
  SubmitOnDraft: 'submit-on-draft',
  /**
   * An approval or a request for changes asked of the author's own pull request, which GitHub
   * refuses.
   */
  VerdictOnOwn: 'verdict-on-own',
} as const);

export type ReviewInvocationFailure =
  (typeof ReviewInvocationFailure)[keyof typeof ReviewInvocationFailure];

export const ReviewEventSource = Object.freeze({ Derived: 'derived', Set: 'set' } as const);

export type ReviewEventSource = (typeof ReviewEventSource)[keyof typeof ReviewEventSource];

/**
 * Defines the checks that find each flag contradicting what an `--only` part fixes.
 */
export const OnlyConflictChecks: readonly Check<OnlyConflictContext>[] = [
  {
    applies: ({ expansion, flags }) => {
      if (flags.codeReview === undefined) {
        return false;
      }
      switch (expansion.codeReview) {
        case CodeReviewSource.Off:
          return flags.codeReview !== expansion.codeReview;
        case undefined:
          return false;
      }
    },
    message: () => '--code-review',
  },
  {
    applies: ({ expansion, flags }) =>
      expansion.lenses !== undefined &&
      flags.lenses !== undefined &&
      flags.lenses !== expansion.lenses,
    message: () => '--lenses',
  },
  {
    applies: ({ expansion, flags }) => {
      if (expansion.lensesRequired !== true) {
        return false;
      }
      switch (flags.lenses) {
        case ReviewLensMode.Agents:
        case ReviewLensMode.Inline:
        case undefined:
          return false;
        case ReviewLensMode.Off:
          return true;
      }
    },
    message: () => `--lenses=${ReviewLensMode.Off}`,
  },
];
