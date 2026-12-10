import type { FeedbackItem } from './feedback-item.mts';
import type { FeedbackSource } from './model.mts';

import { Model } from '../../../base/index.mts';
import { Lazy } from '../../../base/lazy.mts';

import { ContradictionTier, FeedbackReviewEvent, FoldedBodySeparator } from './constants.mts';
import { FeedbackKind } from './model.mts';

/**
 * Owns a list of a review's rated feedback items.
 */
export class FeedbackItems extends Model<readonly FeedbackItem[]> {
  readonly #contradictionsByTier = new Lazy(
    (): Record<ContradictionTier, readonly FeedbackItem[]> =>
      this.raw.reduce<Record<ContradictionTier, readonly FeedbackItem[]>>(
        (tiers, item) => {
          const tier = item.contradictionTier;
          return tier === null ? tiers : { ...tiers, [tier]: [...tiers[tier], item] };
        },
        {
          [ContradictionTier.NeedsDecision]: [],
          [ContradictionTier.Overruled]: [],
          [ContradictionTier.Survives]: [],
        },
      ),
  );
  readonly #inPostingOrder = new Lazy((): readonly FeedbackItem[] =>
    this.raw.toSorted((left, right) => left.compareForPosting(right)),
  );
  readonly #proposals = new Lazy((): readonly FeedbackItem[] =>
    this.raw.filter(item => item.kind === FeedbackKind.Proposal),
  );
  readonly #reviewEvent = new Lazy(
    (): FeedbackReviewEvent =>
      this.raw.some(item => item.requestsChanges)
        ? FeedbackReviewEvent.RequestChanges
        : FeedbackReviewEvent.Approve,
  );
  readonly #sources = new Lazy((): readonly FeedbackSource[] => [
    ...new Map(
      this.raw.flatMap(({ sources }) =>
        sources.map((source): [string, FeedbackSource] => [
          FeedbackItems.sourceKeyOf(source),
          source,
        ]),
      ),
    ).values(),
  ]);

  private constructor(items: readonly FeedbackItem[]) {
    super(items);
  }

  /**
   * The assessed items, grouped by the {@link ContradictionTier} their evidence settles them in.
   */
  public get contradictionsByTier(): Record<ContradictionTier, readonly FeedbackItem[]> {
    return this.#contradictionsByTier.value;
  }

  /**
   * The items in the order a review posts them.
   */
  public get inPostingOrder(): readonly FeedbackItem[] {
    return this.#inPostingOrder.value;
  }

  public get proposals(): readonly FeedbackItem[] {
    return this.#proposals.value;
  }

  /**
   * The review event the items call for, leaving out notes and any finding or question that rests
   * on preference alone.
   */
  public get reviewEvent(): FeedbackReviewEvent {
    return this.#reviewEvent.value;
  }

  /**
   * The sources the items cite, each one listed once.
   */
  public get sources(): readonly FeedbackSource[] {
    return this.#sources.value;
  }

  public static of(items: readonly FeedbackItem[]): FeedbackItems {
    return new FeedbackItems(items);
  }

  /**
   * Builds the key under which two copies of one source count as the same source.
   */
  public static sourceKeyOf({ identity, kind, link }: FeedbackSource): string {
    return JSON.stringify([kind, identity, link ?? '']);
  }

  /**
   * Builds the body of the item the list folds into at the anchor, from the distinct bodies of the
   * items, each one anchored elsewhere led by its place.
   *
   * A review posts every finding it formed, so a fold keeps the text of each finding it takes in,
   * and the place of each that sits elsewhere.
   */
  public foldedBody(anchor: FeedbackItem): string {
    const firstByBody = this.raw.reduce(
      (byBody, item) => (byBody.has(item.body) ? byBody : byBody.set(item.body, item)),
      new Map<string, FeedbackItem>(),
    );
    return [...firstByBody.values()]
      .map(item =>
        item.path === anchor.path && item.line === anchor.line
          ? item.body
          : `\`${item.place}\`: ${item.body}`,
      )
      .join(FoldedBodySeparator);
  }
}
