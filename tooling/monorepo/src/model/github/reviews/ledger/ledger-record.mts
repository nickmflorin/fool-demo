import type {
  ClosedItem,
  Hash,
  HistoryEvent,
  ItemKey,
  ItemKeying,
  PendingItem,
  PendingItemIn,
  ReviewLedgerRecord,
  Round,
  RoundEvent,
  RoundId,
  WriteEvent,
} from './types/index.mts';

import { ReviewWriteClass } from '../../../../config/pull-requests/review-write-classes.mts';
import { Lazy } from '../../../base/lazy.mts';
import { Model } from '../../../base/model.mts';

import { HistoryKind, ItemOrigin, PendingState, WriteState } from './enums.mts';
import { LedgerClosedItem } from './ledger-closed-item.mts';
import { LedgerRound } from './ledger-round.mts';

/**
 * Owns a review ledger record, with every lookup over its rounds, items and recorded writes and
 * every change that returns a new record.
 */
export class LedgerRecord extends Model<ReviewLedgerRecord> {
  readonly #claimedCommentIds = new Lazy(
    (): ReadonlySet<number> => this.#commentIdsClaimedBy(this.raw),
  );
  readonly #reviewClaimedCommentIds = new Lazy(
    (): ReadonlySet<number> =>
      this.#commentIdsClaimedBy({
        closed: this.raw.closed.filter(item => item.origin === ItemOrigin.Review),
        pending: this.raw.pending.filter(item => item.origin === ItemOrigin.Review),
      }),
  );
  readonly #withoutHumanItems = new Lazy(
    (): LedgerRecord =>
      LedgerRecord.of({
        ...this.raw,
        closed: this.raw.closed.filter(item => item.origin !== ItemOrigin.Human),
        pending: this.raw.pending.filter(item => item.origin !== ItemOrigin.Human),
      }),
  );

  private constructor(record: ReviewLedgerRecord) {
    super(record);
  }

  /**
   * The ids of the GitHub comments the record's items and comment writes already account for.
   */
  public get claimedCommentIds(): ReadonlySet<number> {
    return this.#claimedCommentIds.value;
  }

  public get data(): ReviewLedgerRecord {
    return this.raw;
  }

  /**
   * The ids of the GitHub comments that the record's review-origin items and comment writes account
   * for, leaving out the comments of items whose origin is human or migrated.
   */
  public get reviewClaimedCommentIds(): ReadonlySet<number> {
    return this.#reviewClaimedCommentIds.value;
  }

  /**
   * The record with every pending and closed item whose origin is human left out.
   */
  public get withoutHumanItems(): LedgerRecord {
    return this.#withoutHumanItems.value;
  }

  /**
   * Lists the comment ids a recorded write claims, which are none for a review write and none for a
   * write that holds no id.
   *
   * GitHub numbers reviews and comments in separate id ranges, so a review write's id can equal an
   * unrelated comment's id and must not count as a claimed comment id.
   */
  static #claimedCommentIdsOf({ githubCommentId, writeClass }: WriteEvent): readonly number[] {
    switch (writeClass) {
      case ReviewWriteClass.Comment:
      case ReviewWriteClass.Edit:
      case ReviewWriteClass.Reply:
        return githubCommentId === null ? [] : [githubCommentId];
      case ReviewWriteClass.Review:
        return [];
    }
  }

  #commentIdsClaimedBy({
    closed,
    pending,
  }: Pick<ReviewLedgerRecord, 'closed' | 'pending'>): ReadonlySet<number> {
    return new Set([
      ...pending.flatMap(item =>
        item.state === PendingState.OnGithubPending ? [item.githubCommentId] : [],
      ),
      ...closed.flatMap(item => {
        const commentId = LedgerClosedItem.of(item).postedStub?.location?.commentId;
        return commentId === undefined ? [] : [commentId];
      }),
      ...this.raw.writes.flatMap(write => LedgerRecord.#claimedCommentIdsOf(write)),
    ]);
  }

  #isPendingCarriedBy(item: PendingItem, githubReviewId: number): boolean {
    switch (item.state) {
      case PendingState.Drafted:
      case PendingState.OnGithubPending:
      case PendingState.Withheld:
        return false;
      case PendingState.Posting:
        return this.carryingReviewIdOf(item) === githubReviewId;
    }
  }

  public static of(record: ReviewLedgerRecord): LedgerRecord {
    return new LedgerRecord(record);
  }

  /**
   * Lists the items a GitHub review carries in its body alone: the posted items with no comment of
   * their own, and the posting items the review carries.
   */
  public bodyOnlyItemsOf(githubReviewId: number): readonly (ClosedItem | PendingItem)[] {
    return [
      ...this.raw.closed.filter(item => {
        const { postedStub } = LedgerClosedItem.of(item);
        return (
          postedStub !== null &&
          postedStub.location === null &&
          postedStub.githubReviewId === githubReviewId
        );
      }),
      ...this.raw.pending.filter(item => this.#isPendingCarriedBy(item, githubReviewId)),
    ];
  }

  /**
   * Finds the id of the GitHub review that carries a posting item in its body alone, or null where
   * the item was sent as an inline comment or the record holds no successful review write of its
   * payload.
   *
   * GitHub keeps no comment for a finding listed only in a review's body, so the review is all that
   * shows such an item was posted. An inline comment can be deleted or edited on GitHub before the
   * ledger adopts it, so the review that sent one never proves its item was posted.
   */
  public carryingReviewIdOf({
    key,
    payloadHash,
  }: PendingItemIn<typeof PendingState.Posting>): null | number {
    const posting = this.raw.rounds
      .flatMap(({ history }) => history)
      .filter(
        (event): event is Extract<HistoryEvent, { readonly kind: typeof HistoryKind.Posting }> =>
          event.kind === HistoryKind.Posting,
      )
      .findLast(event => event.payloadHash === payloadHash && event.items.includes(key));
    return posting?.bodyOnlyItems?.includes(key) === true
      ? this.postedReviewIdOf(payloadHash)
      : null;
  }

  /**
   * Pairs each value with a new item key in its round, numbered after every key the record holds.
   */
  public keyedItemsIn<Value>({
    round,
    values,
  }: ItemKeying<Value>): readonly (readonly [ItemKey, Value])[] {
    const prefix = `${round}-c`;
    const highest = Math.max(
      0,
      ...[...this.raw.pending, ...this.raw.closed].flatMap(({ key }) =>
        key.startsWith(prefix) ? [Number(key.slice(prefix.length))] : [],
      ),
    );
    return values.map((value, offset): readonly [ItemKey, Value] => [
      `${round}-c${highest + offset + 1}`,
      value,
    ]);
  }

  /**
   * Finds the id of the GitHub review that a payload was posted in, or null where the record holds
   * no successful review write of it.
   */
  public postedReviewIdOf(payloadHash: Hash): null | number {
    const write = this.raw.writes.find(candidate => {
      const isReview = candidate.writeClass === ReviewWriteClass.Review;
      return isReview && candidate.payloadHash === payloadHash;
    });
    switch (write?.state) {
      case undefined:
      case WriteState.Failed:
      case WriteState.Posting:
      case WriteState.Unknown:
        return null;
      case WriteState.Posted:
        return write.githubCommentId;
    }
  }

  /**
   * Finds a round in the record.
   *
   * @throws {RangeError} The record holds no round with the identifier.
   */
  public roundOf(id: RoundId): Round {
    const round = this.raw.rounds.find(candidate => candidate.id === id);
    if (round === undefined) {
      throw new RangeError(`The review ledger names round ${id}, which it does not hold.`);
    }
    return round;
  }

  /**
   * Moves an item from the record's pending list to its closed list.
   */
  public withPendingItemClosed(closedItem: ClosedItem): LedgerRecord {
    return LedgerRecord.of({
      ...this.raw,
      closed: [...this.raw.closed, closedItem],
      pending: this.raw.pending.filter(item => item.key !== closedItem.key),
    });
  }

  /**
   * Replaces the pending item with the same key in the record.
   */
  public withPendingItemReplaced(replacement: PendingItem): LedgerRecord {
    return LedgerRecord.of({
      ...this.raw,
      pending: this.raw.pending.map(item => (item.key === replacement.key ? replacement : item)),
    });
  }

  /**
   * Records a history event on one round of the record.
   */
  public withRoundEvent({ event, round }: RoundEvent): LedgerRecord {
    return LedgerRecord.of({
      ...this.raw,
      rounds: this.raw.rounds.map(candidate =>
        candidate.id === round ? LedgerRound.of(candidate).withEvent(event).data : candidate,
      ),
    });
  }
}
