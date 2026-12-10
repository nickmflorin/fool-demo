import type { ReviewEventSource } from './constants.mts';
import type { AgentEffort, AgentModel } from '../../../../config/agents.mts';
import type { FeedbackSeverity } from '../../../../config/pull-requests/feedback/rating.mts';
import type {
  CodeReviewKeyword,
  CodeReviewSource,
  ReviewEventFlag,
  ReviewLensMode,
  ReviewMode,
  ReviewOnlyExpansion,
  ReviewOnlyPart,
  ReviewPost,
  ReviewSteering,
} from '../../../../config/pull-requests/review-invocation.mts';
import type { ReviewSelectionInput } from '../classifications/types.mts';

/**
 * Defines the flags a review was invoked with, each absent where the caller did not name it.
 */
export interface ReviewInvocationFlags {
  readonly claim?: boolean;
  readonly codeReview?: string;
  readonly despiteConflicts?: boolean;
  readonly effort?: AgentEffort;
  readonly event?: ReviewEventFlag;
  readonly exclude?: readonly string[];
  readonly floor?: FeedbackSeverity;
  readonly full?: boolean;
  readonly include?: readonly string[];
  readonly lenses?: ReviewLensMode;
  readonly lookAt?: readonly string[];
  readonly mode?: ReviewMode;
  readonly model?: AgentModel;
  readonly noAddress?: boolean;
  readonly only?: ReviewOnlyPart;
  readonly post?: ReviewPost;
  readonly presets?: readonly string[];
  readonly refute?: boolean;
  readonly reReview?: boolean;
  readonly target: string;
  readonly verify?: boolean;
}

/**
 * Defines the facts about the reviewed pull request that decide a review invocation's defaults and
 * refusals.
 */
export interface ReviewedPullRequestFacts {
  readonly isBotAuthor: boolean;
  readonly isDraft: boolean;
  readonly isViewersOwn: boolean;
  readonly touchesExecutableCode: boolean;
}

/**
 * Defines what a check for a flag contradicting an `--only` part reads: the settings the part fixes
 * and the flags given.
 */
export interface OnlyConflictContext {
  readonly expansion: ReviewOnlyExpansion;
  readonly flags: ReviewInvocationFlags;
}

/**
 * Defines what a review invocation is resolved from.
 */
export interface ReviewInvocationInput {
  readonly flags: ReviewInvocationFlags;
  readonly pullRequest: ReviewedPullRequestFacts;
}

/**
 * Defines the code review a review invocation runs, by where it comes from.
 */
export type CodeReviewChoice =
  | {
      readonly kind: CodeReviewKeyword;
      readonly level?: never;
      readonly skill?: never;
    }
  | {
      readonly kind: typeof CodeReviewSource.Level;
      readonly level: AgentEffort;
      readonly skill?: never;
    }
  | {
      readonly kind: typeof CodeReviewSource.Skill;
      readonly level?: never;
      readonly skill: string;
    };

/**
 * Defines the review event an invocation set, or the mark that the event is still to be derived.
 */
export type ResolvedReviewEvent =
  | { readonly event: ReviewEventFlag; readonly kind: typeof ReviewEventSource.Set }
  | { readonly event?: never; readonly kind: typeof ReviewEventSource.Derived };

export type ResolvedReviewSelection = Required<
  Pick<ReviewSelectionInput, 'exclude' | 'include' | 'presets'>
>;

/**
 * Defines a resolved review invocation: the settings a review runs with.
 */
export interface IReviewInvocation {
  readonly address: boolean;
  readonly claim: boolean;
  readonly codeReview: CodeReviewChoice;
  readonly despiteConflicts: boolean;
  readonly echo: string;
  readonly effort: AgentEffort | null;
  readonly event: ResolvedReviewEvent;
  readonly floor: FeedbackSeverity | null;
  readonly full: boolean;
  readonly isNarrowed: boolean;
  readonly lenses: ReviewLensMode;
  readonly lookAt: readonly string[];
  readonly mode: ReviewMode;
  readonly model: AgentModel | null;
  readonly only: null | ReviewOnlyPart;
  readonly post: ReviewPost;
  readonly refute: boolean;
  readonly reReview: boolean;
  readonly ruleChunks: boolean;
  readonly selection: ResolvedReviewSelection;
  readonly steering: null | ReviewSteering;
  readonly target: string;
  readonly verify: boolean | null;
}
