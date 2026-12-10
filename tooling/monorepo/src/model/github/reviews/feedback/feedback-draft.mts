import type { FeedbackRelationToLead } from './model.mts';
import type { FeedbackClassification, FeedbackDraftRecord } from './types.mts';

import { Model } from '../../../base/index.mts';
import { Lazy } from '../../../base/lazy.mts';

import { DeveloperRequestSource } from './constants.mts';
import { FeedbackItem } from './feedback-item.mts';
import { FeedbackRating } from './feedback-rating.mts';
import { FeedbackAuthority, FeedbackKind, FeedbackSourceKind } from './model.mts';

/**
 * Owns one item of a review's feedback as it is drafted, before a severity has been rated.
 */
export class FeedbackDraft extends Model<FeedbackDraftRecord> {
  readonly #asRequested = new Lazy(
    (): FeedbackDraft => FeedbackDraft.of(FeedbackDraft.#requestedOf(this.raw)),
  );

  private constructor(record: FeedbackDraftRecord) {
    super(record);
  }

  /**
   * The draft recast as one the developer requested, with the developer's request as its one
   * source.
   */
  public get asRequested(): FeedbackDraft {
    return this.#asRequested.value;
  }

  /**
   * Whether the developer's request is among the draft's sources.
   */
  public get isRequested(): boolean {
    return this.raw.sources.some(source => source.kind === FeedbackSourceKind.Request);
  }

  public get record(): FeedbackDraftRecord {
    return this.raw;
  }

  public get relationToLead(): FeedbackRelationToLead | undefined {
    return this.raw.relationToLead;
  }

  static #requestedOf(record: FeedbackDraftRecord): FeedbackDraftRecord {
    switch (record.kind) {
      case FeedbackKind.Finding:
      case FeedbackKind.Question:
        return {
          ...record,
          authority: FeedbackAuthority.Request,
          sources: [DeveloperRequestSource],
        };
      case FeedbackKind.Note:
        return { ...record, sources: [DeveloperRequestSource] };
    }
  }

  public static of(record: FeedbackDraftRecord): FeedbackDraft {
    return new FeedbackDraft(record);
  }

  /**
   * Rates a drafted finding or question with a severity, and passes a note through unrated.
   */
  public classified(classification: FeedbackClassification = {}): FeedbackItem {
    switch (this.raw.kind) {
      case FeedbackKind.Finding:
      case FeedbackKind.Question:
        return FeedbackItem.of({
          ...this.raw,
          severity: FeedbackRating.of({ assessed: this.raw, classification }).severity,
        });
      case FeedbackKind.Note:
        return FeedbackItem.of(this.raw);
    }
  }
}
