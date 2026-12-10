import type { IOpenEarlierFindings } from '../../re-review/types.mts';
import type { IReviewComposition } from '../../types.mts';
import type { FeedbackItem } from '../feedback-item.mts';
import type { FeedbackSet } from '../feedback-set.mts';
import type { ComposedItem, ComposedReviewOptions, ReviewFold } from './types.mts';

import { Lazy } from '../../../../base/lazy.mts';
import { ContradictionTier, FeedbackReviewEvent } from '../constants.mts';
import { FeedbackItems } from '../feedback-items.mts';

/**
 * Composes the lens, rule and correctness feedback of one review into the items it posts and the
 * event it calls for, which the pull request's open earlier findings can hold at `REQUEST_CHANGES`.
 *
 * A contradicting item is never merged or deduplicated, because its evidence tier settles it, and
 * an item needing a decision is never dropped, so the review does not post until the developer
 * decides it.
 */
export class ComposedReview {
  readonly #composition: IReviewComposition;
  readonly #correctness: FeedbackSet;
  readonly #lenses: FeedbackSet;
  readonly #rules: FeedbackSet;
  readonly #fold = new Lazy((): ReviewFold => {
    const parts = [this.#lenses, this.#rules, this.#correctness];
    const lensAndRules = this.#lenses
      .withIdsSharedAcross(parts)
      .collapsed.absorbing(this.#rules.withIdsSharedAcross(parts).collapsed);
    const lensWithCorrectness = lensAndRules.merged.absorbing(
      this.#correctness.withIdsSharedAcross(parts).collapsed,
    );
    return {
      lensAndRules,
      lensWithCorrectness,
      rulesWithCorrectness: lensAndRules.remaining.absorbing(lensWithCorrectness.remaining),
    };
  });
  readonly #contradictions = new Lazy((): readonly FeedbackItem[] => {
    const { lensAndRules, lensWithCorrectness, rulesWithCorrectness } = this.#fold.value;
    return [
      ...lensAndRules.contradictions,
      ...lensWithCorrectness.contradictions,
      ...rulesWithCorrectness.contradictions,
    ];
  });
  readonly #openEarlierFindings: IOpenEarlierFindings;
  readonly #event = new Lazy((): FeedbackReviewEvent | null => {
    switch (
      this.#openEarlierFindings.heldEventOf(
        FeedbackItems.of(this.items.map(({ item }) => item)).reviewEvent,
      )
    ) {
      case FeedbackReviewEvent.Approve:
        return this.#composition.isComplete && this.needsDecision.length === 0
          ? FeedbackReviewEvent.Approve
          : null;
      case FeedbackReviewEvent.RequestChanges:
        return FeedbackReviewEvent.RequestChanges;
    }
  });
  readonly #items = new Lazy((): readonly ComposedItem[] => {
    const { lensWithCorrectness, rulesWithCorrectness } = this.#fold.value;
    return FeedbackItems.of([
      ...lensWithCorrectness.merged.items,
      ...rulesWithCorrectness.merged.items,
      ...rulesWithCorrectness.remaining.items,
      ...this.upheld,
    ]).inPostingOrder.map((item, index): ComposedItem => ({ id: `f${index + 1}`, item }));
  });
  readonly #tiers = new Lazy(
    () => FeedbackItems.of(this.#contradictions.value).contradictionsByTier,
  );

  private constructor({
    composition,
    correctness,
    lenses,
    openEarlierFindings,
    rules,
  }: ComposedReviewOptions) {
    this.#composition = composition;
    this.#correctness = correctness;
    this.#lenses = lenses;
    this.#openEarlierFindings = openEarlierFindings;
    this.#rules = rules;
  }

  /**
   * The review event the posted items call for, or null where the review stays pending.
   *
   * An incomplete composition withholds APPROVE, so a part that did not run never approves by
   * default.
   *
   * An earlier round's fix or blocking finding on a thread still unresolved holds the event at
   * `REQUEST_CHANGES`, however the posted items rate.
   */
  public get event(): FeedbackReviewEvent | null {
    return this.#event.value;
  }

  /**
   * Whether the review can post, which it cannot while an item needs a decision.
   */
  public get isReadyToPost(): boolean {
    return this.needsDecision.length === 0;
  }

  /**
   * The items the review posts, the most serious first, each with its id.
   */
  public get items(): readonly ComposedItem[] {
    return this.#items.value;
  }

  /**
   * The contradicting items whose failing input refutation did not settle, put to the developer.
   */
  public get needsDecision(): readonly FeedbackItem[] {
    return this.#tiers.value[ContradictionTier.NeedsDecision];
  }

  /**
   * The contradicting items that yield to the rule or lens they contradict and are not posted.
   */
  public get overruled(): readonly FeedbackItem[] {
    return this.#tiers.value[ContradictionTier.Overruled];
  }

  /**
   * The contradicting items that name a failing input refutation settled, which post with the
   * review.
   */
  public get upheld(): readonly FeedbackItem[] {
    return this.#tiers.value[ContradictionTier.Survives];
  }

  public static of(options: ComposedReviewOptions): ComposedReview {
    return new ComposedReview(options);
  }
}
