import type {
  FeedbackFold,
  FeedbackMerge,
  FeedbackSetOptions,
  FoldCheck,
  FoldedFeedback,
  FoldedFeedbackSetData,
  FoldTargetSearch,
  KeptWithOptions,
  LowerPlacement,
} from './types.mts';
import type { CompositionPart } from '../../../../config/pull-requests/composition.mts';

import { Lazy } from '../../../base/lazy.mts';

import { FeedbackItem } from './feedback-item.mts';
import { FeedbackItems } from './feedback-items.mts';

/**
 * Holds the feedback items of one part of a review and merges those that state one finding.
 *
 * Precedence among the parts of one review is lens over rules over correctness: a review lens is an
 * authority that outranks a general rule, and a rule extends that one step down to the correctness
 * source.
 *
 * A fold keeps the stronger of two ratings, so that a lens never lowers a blocking finding and
 * approves a review that should request changes, and it keeps the text of every item it takes in,
 * because a review posts every finding it formed. Where a fold places the winning item on the
 * higher item's anchor rather than its own, it drops the winner's suggestion, because a GitHub
 * suggestion block replaces the exact lines it was written against.
 */
export class FeedbackSet {
  readonly #data: FoldedFeedbackSetData;
  readonly #ambiguousIds = new Lazy(
    (): Set<string> =>
      new Set([
        ...this.#data.ambiguousIds,
        ...FeedbackSet.#repeatedIdsOf(this.#data.entries.flatMap(({ ids }) => [...ids])),
      ]),
  );
  readonly #collapsed = new Lazy(
    (): FeedbackSet =>
      new FeedbackSet({
        ambiguousIds: this.#data.ambiguousIds,
        entries: this.#data.entries.reduce<readonly FoldedFeedback[]>(
          (kept, entry) => this.#keptWith({ entry, kept }),
          [],
        ),
        part: this.#data.part,
      }),
  );
  readonly #ids = new Lazy(
    (): Set<string> => new Set(this.#data.entries.flatMap(({ ids }) => [...ids])),
  );
  readonly #items = new Lazy((): FeedbackItem[] => this.#data.entries.map(({ item }) => item));

  private constructor(data: FoldedFeedbackSetData) {
    this.#data = data;
  }

  /**
   * This set with each group of items that state one finding merged into one item.
   */
  public get collapsed(): FeedbackSet {
    return this.#collapsed.value;
  }

  public get items(): FeedbackItem[] {
    return this.#items.value;
  }

  public get part(): CompositionPart {
    return this.#data.part;
  }

  static #collapsesInto({ ambiguousIds, higher, lower }: FoldCheck): boolean {
    const target = lower.item.duplicateTarget;
    if (
      higher.item.isContradicting ||
      lower.item.isContradicting ||
      (target !== null && ambiguousIds.has(target))
    ) {
      return false;
    }
    return (
      FeedbackSet.#isMarkedDuplicateById({ higher, lower }) ||
      (higher.item.isColocatedWith(lower.item) && lower.item.sharesSubjectWith(higher.item))
    );
  }

  static #foldedInto({ absorbed, higher }: FeedbackFold): FoldedFeedback {
    const absorbedItems = absorbed.map(({ item }) => item);
    const winner = absorbedItems.reduce(
      (best, item) => (item.rank > best.rank ? item : best),
      higher.item,
    );
    const placed = higher.item.isColocatedWith(winner)
      ? winner
      : FeedbackItem.of({
          ...winner.record,
          line: higher.item.line,
          path: higher.item.path,
          suggestion: undefined,
        });
    const folded = {
      ...placed.record,
      body: FeedbackItems.of([winner, higher.item, ...absorbedItems]).foldedBody(placed),
      sources: [...FeedbackItems.of([higher.item, ...absorbedItems]).sources],
    };
    return {
      ids: new Set([higher, ...absorbed].flatMap(({ ids }) => [...ids])),
      item: FeedbackItem.of(
        higher.item.id === undefined ? folded : { ...folded, id: higher.item.id },
      ),
    };
  }

  static #foldEitherWay({ ambiguousIds, higher, lower }: FoldCheck): FeedbackFold | null {
    if (FeedbackSet.#collapsesInto({ ambiguousIds, higher, lower })) {
      return { absorbed: [lower], higher };
    }
    return FeedbackSet.#collapsesInto({ ambiguousIds, higher: lower, lower: higher })
      ? { absorbed: [higher], higher: lower }
      : null;
  }

  static #isMarkedDuplicateById({ higher, lower }: Omit<FoldCheck, 'ambiguousIds'>): boolean {
    const target = lower.item.duplicateTarget;
    return target !== null && higher.ids.has(target);
  }

  static #repeatedIdsOf(ids: readonly string[]): string[] {
    return [
      ...ids
        .reduce(
          (counts, id) => counts.set(id, (counts.get(id) ?? 0) + 1),
          new Map<string, number>(),
        )
        .entries(),
    ].flatMap(([id, count]) => (count > 1 ? [id] : []));
  }

  #keptWith({ entry, kept }: KeptWithOptions): FoldedFeedback[] {
    const ambiguousIds = this.#ambiguousIds.value;
    for (const [index, earlier] of kept.entries()) {
      const fold = FeedbackSet.#foldEitherWay({ ambiguousIds, higher: earlier, lower: entry });
      if (fold !== null) {
        return kept.with(index, FeedbackSet.#foldedInto(fold));
      }
    }
    return [...kept, entry];
  }

  #targetOf({ ambiguousIds, lower }: FoldTargetSearch): FoldedFeedback | null {
    return (
      this.#data.entries.find(
        higher =>
          FeedbackSet.#isMarkedDuplicateById({ higher, lower }) &&
          FeedbackSet.#collapsesInto({ ambiguousIds, higher, lower }),
      ) ??
      this.#data.entries.find(higher =>
        FeedbackSet.#collapsesInto({ ambiguousIds, higher, lower }),
      ) ??
      null
    );
  }

  public static of({ items, part }: FeedbackSetOptions): FeedbackSet {
    return new FeedbackSet({
      ambiguousIds: new Set(),
      entries: items.map(item => ({ ids: new Set(item.id === undefined ? [] : [item.id]), item })),
      part,
    });
  }

  /**
   * Folds a lower-precedence set into this one, returning the merged set, the lower items that
   * remain and the contradictions set aside.
   *
   * Where a lower item collapses into a higher one, the rating of the more severe of the two
   * stands, the higher item on a tie, and the text and sources of both are kept. A contradicting
   * item is never merged, because it is settled by its own evidence.
   */
  public absorbing(lower: FeedbackSet): FeedbackMerge {
    const ambiguousIds = new Set([
      ...this.#ambiguousIds.value,
      ...lower.#ambiguousIds.value,
      ...[...lower.#ids.value].filter(id => this.#ids.value.has(id)),
    ]);
    const placements = lower.#data.entries.flatMap((entry): LowerPlacement[] =>
      entry.item.isContradicting
        ? []
        : [{ entry, target: this.#targetOf({ ambiguousIds, lower: entry }) }],
    );
    return {
      contradictions: lower.items.filter(item => item.isContradicting),
      merged: new FeedbackSet({
        ambiguousIds,
        entries: this.#data.entries.map(higher =>
          FeedbackSet.#foldedInto({
            absorbed: placements.flatMap(({ entry, target }) => (target === higher ? [entry] : [])),
            higher,
          }),
        ),
        part: this.#data.part,
      }),
      remaining: new FeedbackSet({
        ambiguousIds,
        entries: placements.flatMap(({ entry, target }) => (target === null ? [entry] : [])),
        part: lower.#data.part,
      }),
    };
  }

  /**
   * Marks as ambiguous, in a copy of this set, each id that more than one of the given parts
   * carries.
   */
  public withIdsSharedAcross(parts: readonly FeedbackSet[]): FeedbackSet {
    return new FeedbackSet({
      ...this.#data,
      ambiguousIds: new Set([
        ...this.#data.ambiguousIds,
        ...FeedbackSet.#repeatedIdsOf(parts.flatMap(part => [...part.#ids.value])),
      ]),
    });
  }
}
