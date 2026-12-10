import type { ClosedItem, PostedStub } from './types/index.mts';

import { Lazy } from '../../../base/lazy.mts';
import { Model } from '../../../base/model.mts';

import { ClosedState } from './enums.mts';

/**
 * Owns one closed item of a review ledger.
 */
export class LedgerClosedItem extends Model<ClosedItem> {
  readonly #postedStub = new Lazy((): null | PostedStub => {
    switch (this.raw.closedAs) {
      case ClosedState.DeferredToFollowUp:
      case ClosedState.Dropped:
      case ClosedState.FixedBeforePost:
        return null;
      case ClosedState.Posted:
        return this.raw;
    }
  });

  private constructor(item: ClosedItem) {
    super(item);
  }

  public get data(): ClosedItem {
    return this.raw;
  }

  /**
   * The item as one that was posted to GitHub, or null where it closed another way.
   */
  public get postedStub(): null | PostedStub {
    return this.#postedStub.value;
  }

  public static of(item: ClosedItem): LedgerClosedItem {
    return new LedgerClosedItem(item);
  }
}
