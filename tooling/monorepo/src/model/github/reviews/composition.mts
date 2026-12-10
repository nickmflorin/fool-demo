import type { CompositionRecord, IReviewComposition } from './types.mts';

import {
  CompositionPart,
  PartStatus,
  PartStatuses,
} from '../../../config/pull-requests/composition.mts';
import { Lazy } from '../../base/lazy.mts';

/**
 * Resolves whether a review round's recorded composition lets its review post.
 */
export class ReviewComposition implements IReviewComposition {
  readonly #record: CompositionRecord | null;
  readonly #hasUnansweredQuestion = new Lazy(
    (): boolean => this.#record !== null && this.#record.unansweredQuestions > 0,
  );
  readonly #isComplete = new Lazy(
    (): boolean =>
      this.#record !== null &&
      this.#record.unansweredQuestions === 0 &&
      this.unsettledParts.length === 0 &&
      Object.values(this.#record.parts).some(status => status === PartStatus.Returned),
  );
  readonly #unsettledParts = new Lazy((): CompositionPart[] => {
    const record = this.#record;
    if (record === null) {
      return Object.values(CompositionPart);
    }
    return Object.values(CompositionPart).filter(
      part => !PartStatuses[record.parts[part]].isSettled,
    );
  });

  private constructor(record: CompositionRecord | null) {
    this.#record = record;
  }

  public get hasUnansweredQuestion(): boolean {
    return this.#hasUnansweredQuestion.value;
  }

  public get isComplete(): boolean {
    return this.#isComplete.value;
  }

  public get record(): CompositionRecord | null {
    return this.#record;
  }

  public get unsettledParts(): readonly CompositionPart[] {
    return this.#unsettledParts.value;
  }

  public static of(record: CompositionRecord | null): ReviewComposition {
    return new ReviewComposition(record);
  }
}
