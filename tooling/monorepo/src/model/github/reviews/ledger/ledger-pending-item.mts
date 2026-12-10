import type { FeedbackItemRecord } from '../feedback/types.mts';
import type {
  ClosedItem,
  ClosedOrigin,
  ItemClosing,
  PendingItem,
  PendingOrigin,
  PendingStatus,
  Timestamp,
} from './types/index.mts';

import { Model } from '../../../base/model.mts';
import { FeedbackItem } from '../feedback/feedback-item.mts';

import { ClosedState, DropReason, ItemOrigin } from './enums.mts';

/**
 * Owns one pending item of a review ledger and the items it becomes when it moves or closes.
 */
export class LedgerPendingItem extends Model<PendingItem> {
  private constructor(item: PendingItem) {
    super(item);
  }

  public get data(): PendingItem {
    return this.raw;
  }

  static #closedOriginOf(item: PendingOrigin): ClosedOrigin {
    switch (item.origin) {
      case ItemOrigin.Human:
        return { origin: ItemOrigin.Human };
      case ItemOrigin.Migrated:
        return { origin: ItemOrigin.Migrated, severity: item.severity };
      case ItemOrigin.Review:
        return LedgerPendingItem.#reviewOriginOf(item.item);
    }
  }

  static #pendingOriginOf(item: PendingOrigin): PendingOrigin {
    switch (item.origin) {
      case ItemOrigin.Human:
        return { origin: ItemOrigin.Human };
      case ItemOrigin.Migrated:
        return { origin: ItemOrigin.Migrated, severity: item.severity };
      case ItemOrigin.Review:
        return { item: item.item, origin: ItemOrigin.Review };
    }
  }

  static #reviewOriginOf(feedback: FeedbackItemRecord): ClosedOrigin {
    const { assessed } = FeedbackItem.of(feedback);
    return assessed === null
      ? { origin: ItemOrigin.Review }
      : {
          classification: assessed.classification ?? '',
          origin: ItemOrigin.Review,
          severity: assessed.severity,
        };
  }

  public static of(item: PendingItem): LedgerPendingItem {
    return new LedgerPendingItem(item);
  }

  /**
   * Builds the closed item the pending item becomes.
   */
  public closed({ at, status }: ItemClosing): ClosedItem {
    return {
      closedAt: at,
      contentHash: this.raw.contentHash,
      key: this.raw.key,
      round: this.raw.round,
      ...LedgerPendingItem.#closedOriginOf(this.raw),
      ...status,
    };
  }

  /**
   * Builds the closed item the pending item becomes once GitHub deleted its comment, dropped as
   * deleted on GitHub.
   */
  public deletedOnGithub(at: Timestamp): ClosedItem {
    return this.closed({
      at,
      status: { closedAs: ClosedState.Dropped, reason: DropReason.DeletedOnGithub },
    });
  }

  /**
   * Moves the pending item to another status, keeping its fields and its origin.
   */
  public withStatus(status: PendingStatus): PendingItem {
    return {
      anchor: this.raw.anchor,
      bodyFile: this.raw.bodyFile,
      contentHash: this.raw.contentHash,
      key: this.raw.key,
      round: this.raw.round,
      ...LedgerPendingItem.#pendingOriginOf(this.raw),
      ...status,
    };
  }
}
