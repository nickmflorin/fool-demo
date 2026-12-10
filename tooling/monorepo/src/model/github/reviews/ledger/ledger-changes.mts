import type {
  ClosedItem,
  HumanComment,
  HumanItems,
  HumanStub,
  ItemKey,
  LedgerChangesData,
  PendingItem,
} from './types/index.mts';

import { Model } from '../../../base/model.mts';

import { ClosedState, GithubReviewState, ItemOrigin, PendingState } from './enums.mts';
import { contentHashOf, itemBodyFileOf } from './items.mts';

/**
 * Owns a ledger's unsaved changes: its record, with the item bodies to be written and removed when
 * the ledger is next saved.
 */
export class LedgerChanges extends Model<LedgerChangesData> {
  private constructor(changes: LedgerChangesData) {
    super(changes);
  }

  public get data(): LedgerChangesData {
    return this.raw;
  }

  static #humanPendingItemOf({ comment, key, round }: HumanComment): PendingItem {
    return {
      anchor: comment.anchor,
      bodyFile: itemBodyFileOf(key),
      contentHash: contentHashOf(comment.body),
      githubCommentId: comment.id,
      key,
      origin: ItemOrigin.Human,
      round,
      state: PendingState.OnGithubPending,
    };
  }

  static #humanStubOf({ at, comment, githubReviewId, key, round }: HumanStub): ClosedItem {
    return {
      closedAs: ClosedState.Posted,
      closedAt: at,
      contentHash: contentHashOf(comment.body),
      githubReviewId,
      key,
      location: { commentId: comment.id, threadId: comment.threadId },
      origin: ItemOrigin.Human,
      replyState: comment.replyState,
      round,
    };
  }

  public static of(changes: LedgerChangesData): LedgerChanges {
    return new LedgerChanges(changes);
  }

  /**
   * Removes from the changes every item that claims the given GitHub comment, and marks each one's
   * body for removal, so the comment can be claimed again.
   */
  public withCommentClaimReleased(commentId: number): LedgerChanges {
    const released = new Set([
      ...this.raw.record.pending.flatMap(item =>
        item.githubCommentId === commentId ? [item.key] : [],
      ),
      ...this.raw.record.closed.flatMap(item =>
        item.location?.commentId === commentId ? [item.key] : [],
      ),
    ]);
    return [...released].reduce(
      (current, key) => current.withItemBodyRemoved(key),
      LedgerChanges.of({
        ...this.raw,
        record: {
          ...this.raw.record,
          closed: this.raw.record.closed.filter(({ key }) => !released.has(key)),
          pending: this.raw.record.pending.filter(({ key }) => !released.has(key)),
        },
      }),
    );
  }

  /**
   * Records comments on GitHub that the ledger lacks as items whose origin is human.
   */
  public withHumanItems({ at, githubReviewId, keyed, round, state }: HumanItems): LedgerChanges {
    switch (state) {
      case GithubReviewState.Pending:
        return LedgerChanges.of({
          ...this.raw,
          record: {
            ...this.raw.record,
            pending: [
              ...this.raw.record.pending,
              ...keyed.map(([key, comment]) =>
                LedgerChanges.#humanPendingItemOf({ comment, key, round }),
              ),
            ],
          },
        }).withItemBodies(keyed.map(([key, { body }]) => [key, body] as const));
      case GithubReviewState.Submitted:
        return LedgerChanges.of({
          ...this.raw,
          record: {
            ...this.raw.record,
            closed: [
              ...this.raw.record.closed,
              ...keyed.map(([key, comment]) =>
                LedgerChanges.#humanStubOf({ at, comment, githubReviewId, key, round }),
              ),
            ],
          },
        });
    }
  }

  /**
   * Adds item bodies to be written when the ledger is next saved, and cancels any removal the
   * changes marked for the same keys.
   */
  public withItemBodies(bodies: readonly (readonly [ItemKey, string])[]): LedgerChanges {
    const added = new Map(bodies);
    return LedgerChanges.of({
      ...this.raw,
      bodies: new Map([...this.raw.bodies, ...added]),
      removedBodies: new Set([...this.raw.removedBodies].filter(key => !added.has(key))),
    });
  }

  /**
   * Marks an item's body for removal when the ledger is next saved.
   */
  public withItemBodyRemoved(key: ItemKey): LedgerChanges {
    return LedgerChanges.of({
      ...this.raw,
      removedBodies: new Set([...this.raw.removedBodies, key]),
    });
  }
}
