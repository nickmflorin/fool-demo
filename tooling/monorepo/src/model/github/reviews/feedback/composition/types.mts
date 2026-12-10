import type { PartStatus } from '../../../../../config/pull-requests/composition.mts';
import type { IOpenEarlierFindings } from '../../re-review/types.mts';
import type { IReviewComposition } from '../../types.mts';
import type { FeedbackDraft } from '../feedback-draft.mts';
import type { FeedbackItem } from '../feedback-item.mts';
import type { FeedbackSet } from '../feedback-set.mts';
import type { ReviewLead } from '../model.mts';
import type { FeedbackMerge } from '../types.mts';

/**
 * Defines an item as the composed review posts it, with the id it is referred to by.
 */
export interface ComposedItem {
  readonly id: string;
  readonly item: FeedbackItem;
}

/**
 * Defines the parts a review is composed from, and the pull request's open earlier findings that
 * hold its event.
 */
export interface ComposedReviewOptions {
  readonly composition: IReviewComposition;
  readonly correctness: FeedbackSet;
  readonly lenses: FeedbackSet;
  readonly openEarlierFindings: IOpenEarlierFindings;
  readonly rules: FeedbackSet;
}

/**
 * Defines a composition input file as read, before its text is parsed.
 */
export interface CompositionFileText {
  readonly path: string;
  readonly text: string;
}

/**
 * Defines what a run of the composition supplies to the composed review's report, beside the review
 * itself.
 */
export interface ComposedReviewReportOptions {
  readonly itemsFile: string;
  readonly pullRequest: number;
  /**
   * Whether the composition was recorded in the review procedure log.
   */
  readonly recorded: boolean;
}

/**
 * Defines a review part's file as parsed, with the path it was read from.
 */
export interface ReviewPartFileData<Item> {
  readonly items: readonly Item[];
  readonly path: string;
}

export interface ReviewFold {
  readonly lensAndRules: FeedbackMerge;
  readonly lensWithCorrectness: FeedbackMerge;
  readonly rulesWithCorrectness: FeedbackMerge;
}

/**
 * Defines one part of a review: its items where it returned, and its status otherwise.
 */
export type ReviewPart<Item> =
  | {
      readonly items: readonly Item[];
      readonly status: typeof PartStatus.Returned;
    }
  | {
      readonly items?: never;
      readonly status: Exclude<PartStatus, typeof PartStatus.Returned>;
    };

/**
 * Defines the parts a review is composed from, the drafts the developer requested, the source that
 * filled the correctness part, the lead section the review opens with where it has one, and the
 * pull request's open earlier findings that hold its event.
 */
export interface ReviewComposerOptions {
  readonly correctness: ReviewPart<FeedbackDraft>;
  readonly defectsSource: null | string;
  readonly lead?: ReviewLead;
  readonly lenses: ReviewPart<FeedbackItem>;
  readonly openEarlierFindings: IOpenEarlierFindings;
  readonly requested?: readonly FeedbackDraft[];
  readonly rules: ReviewPart<FeedbackItem>;
}
