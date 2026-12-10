import type { Result } from '@tooling/lib/errors';

import type { ClosedState } from './enums.mts';
import type {
  ClosingMove,
  EventsOf,
  EventsPerRound,
  HistoryEventBase,
  ItemKey,
  LedgerChangesData,
  LedgerContext,
  PendingItem,
  ReviewLedgerRecord,
  Round,
  RoundId,
  StatusMove,
  Timestamp,
} from './types/index.mts';

import { ItemOrigin, PendingState, RoundState } from './enums.mts';
import { IllegalTransition } from './errors/index.mts';
import { ledgerTimestampOf } from './items.mts';
import { LedgerChanges } from './ledger-changes.mts';
import { LedgerPendingItem } from './ledger-pending-item.mts';
import { LedgerRecord } from './ledger-record.mts';

/**
 * Defines a move that takes a pending item out of its current state.
 */
export const ItemMove = Object.freeze({
  Defer: 'defer',
  Drop: 'drop',
  /**
   * The move that returns the items of a post that never reached GitHub, or that GitHub refused, to
   * drafts, so they can be posted again.
   */
  FailPosting: 'fail-posting',
  FixBeforePost: 'fix-before-post',
  FoldIn: 'fold-in',
  JoinPending: 'join-pending',
  Post: 'post',
  Rebuild: 'rebuild',
  Release: 'release',
  RemoveFromBody: 'remove-from-body',
  StartPosting: 'start-posting',
  Withhold: 'withhold',
} as const);

export type ItemMove = (typeof ItemMove)[keyof typeof ItemMove];

/**
 * Defines a move a review round can be asked to make.
 */
export const RoundMove = Object.freeze({
  AddItems: 'add-items',
  Close: 'close',
  Publish: 'publish',
  RecordComposition: 'record-composition',
  Supersede: 'supersede',
  TakeFoldedItems: 'take-folded-items',
} as const);

export type RoundMove = (typeof RoundMove)[keyof typeof RoundMove];

/**
 * Defines the pending states each item move may start from.
 */
export const ItemMoveSources = {
  [ItemMove.Defer]: [PendingState.Drafted, PendingState.Withheld],
  [ItemMove.Drop]: [PendingState.Drafted, PendingState.Withheld],
  [ItemMove.FailPosting]: [PendingState.Posting],
  [ItemMove.FixBeforePost]: [PendingState.Drafted, PendingState.Withheld],
  [ItemMove.FoldIn]: [PendingState.Drafted, PendingState.Withheld],
  [ItemMove.JoinPending]: [PendingState.Posting],
  [ItemMove.Post]: [PendingState.OnGithubPending, PendingState.Posting],
  [ItemMove.Rebuild]: [PendingState.OnGithubPending, PendingState.Posting],
  [ItemMove.Release]: [PendingState.Withheld],
  [ItemMove.RemoveFromBody]: [PendingState.Posting],
  [ItemMove.StartPosting]: [PendingState.Drafted],
  [ItemMove.Withhold]: [PendingState.Drafted],
} as const satisfies Record<ItemMove, readonly PendingState[]>;

/**
 * Reports whether an item move publishes an item's text to GitHub.
 *
 * Only such a move is refused for an item whose origin is human, because the author's notes are
 * private and are never published.
 */
const publishesText = (move: ItemMove): boolean => move === ItemMove.StartPosting;

/**
 * Reports whether an item of an origin may have its text published to GitHub.
 *
 * An item whose origin is human holds the author's own notes, which are private and are never
 * published.
 */
const isPublishableOrigin = (origin: ItemOrigin): boolean => origin !== ItemOrigin.Human;

/**
 * Defines the round states each round move may start from.
 */
export const RoundMoveSources = {
  [RoundMove.AddItems]: [RoundState.Forming, RoundState.HeldLocal, RoundState.Pending],
  [RoundMove.Close]: [
    RoundState.Forming,
    RoundState.HeldLocal,
    RoundState.Pending,
    RoundState.Submitted,
    RoundState.Superseded,
  ],
  [RoundMove.Publish]: [RoundState.HeldLocal],
  [RoundMove.RecordComposition]: [RoundState.Forming, RoundState.HeldLocal, RoundState.Pending],
  [RoundMove.Supersede]: [
    RoundState.Forming,
    RoundState.HeldLocal,
    RoundState.Pending,
    RoundState.Submitted,
  ],
  [RoundMove.TakeFoldedItems]: [RoundState.Forming, RoundState.HeldLocal, RoundState.Pending],
} as const satisfies Record<RoundMove, readonly RoundState[]>;

/**
 * Defines the round states in which a move of the pull request's head concerns the round.
 */
export const TracksHeadOfState = {
  [RoundState.Closed]: false,
  [RoundState.Forming]: true,
  [RoundState.HeldLocal]: true,
  [RoundState.Pending]: true,
  [RoundState.Submitted]: true,
  [RoundState.Superseded]: false,
} as const satisfies Record<RoundState, boolean>;

/**
 * Defines the round states in which the round's review is expected to exist on GitHub.
 */
export const ExpectsReviewOfState = {
  [RoundState.Closed]: false,
  [RoundState.Forming]: true,
  [RoundState.HeldLocal]: false,
  [RoundState.Pending]: true,
  [RoundState.Submitted]: true,
  [RoundState.Superseded]: false,
} as const satisfies Record<RoundState, boolean>;

/**
 * Defines the events of a move that records no history.
 */
export const noEvents: EventsOf = () => [];

/**
 * Applies item and round moves to a ledger's changes, refusing any move its source state does not
 * allow.
 */
export class LedgerTransitions {
  readonly #context: LedgerContext;

  private constructor(context: LedgerContext) {
    this.#context = context;
  }

  public get now(): Timestamp {
    return ledgerTimestampOf(this.#context.now());
  }

  public get record(): ReviewLedgerRecord {
    return this.#context.changes.record;
  }

  #movable(
    keys: readonly ItemKey[],
    move: ItemMove,
  ): Result<readonly PendingItem[], IllegalTransition> {
    const pending = new Map(this.record.pending.map(item => [item.key, item]));
    const blocked = keys.find(key => {
      const item = pending.get(key);
      return (
        item === undefined ||
        !ItemMoveSources[move].some(source => source === item.state) ||
        (publishesText(move) && !isPublishableOrigin(item.origin))
      );
    });
    if (blocked !== undefined) {
      return {
        error: new IllegalTransition({ from: this.#stateOf(blocked), item: blocked, move }),
      };
    }
    const requested = new Set(keys);
    return { data: this.record.pending.filter(({ key }) => requested.has(key)) };
  }

  #stateOf(key: ItemKey): ClosedState | null | PendingState {
    const pending = this.record.pending.find(item => item.key === key);
    const closed = this.record.closed.find(item => item.key === key);
    return pending?.state ?? closed?.closedAs ?? null;
  }

  public static of(context: LedgerContext): LedgerTransitions {
    return new LedgerTransitions(context);
  }

  public baseOf(round: Round): HistoryEventBase {
    return { at: this.now, headSha: round.reviewedHeadSha, session: this.#context.sessionId };
  }

  public closedItems({
    eventsOf,
    items,
    move,
    removesBody,
    statusOf,
  }: ClosingMove): Result<LedgerChangesData, IllegalTransition> {
    const { data, error } = this.#movable(items, move);
    if (error) {
      return { error };
    }
    const closed = data.reduce(
      (record, item) =>
        record.withPendingItemClosed(
          LedgerPendingItem.of(item).closed({ at: this.now, status: statusOf(item) }),
        ),
      LedgerRecord.of(this.record),
    );
    const changes = LedgerChanges.of({
      ...this.#context.changes,
      record: this.withEventsPerRound(closed.data, { eventsOf, items: data }),
    });
    return {
      data: removesBody
        ? data.reduce((current, { key }) => current.withItemBodyRemoved(key), changes).data
        : changes.data,
    };
  }

  public movedStatus({
    eventsOf,
    items,
    move,
    statusOf,
  }: StatusMove): Result<LedgerChangesData, IllegalTransition> {
    const { data, error } = this.#movable(items, move);
    if (error) {
      return { error };
    }
    const moved = data.reduce(
      (record, item) =>
        record.withPendingItemReplaced(LedgerPendingItem.of(item).withStatus(statusOf(item))),
      LedgerRecord.of(this.record),
    );
    return {
      data: {
        ...this.#context.changes,
        record: this.withEventsPerRound(moved.data, { eventsOf, items: data }),
      },
    };
  }

  public roundIn(id: RoundId, move: RoundMove): Result<Round, IllegalTransition> {
    const round = this.record.rounds.find(candidate => candidate.id === id);
    if (round === undefined || !RoundMoveSources[move].some(source => source === round.state)) {
      return {
        error: new IllegalTransition({
          from: round === undefined ? null : round.state,
          move,
          round: id,
        }),
      };
    }
    return { data: round };
  }

  public withEventsPerRound(
    record: ReviewLedgerRecord,
    { eventsOf, items }: EventsPerRound,
  ): ReviewLedgerRecord {
    return [...Map.groupBy(items, ({ round }) => round)].reduce((current, [id, members]) => {
      const round = current.roundOf(id);
      const events = eventsOf({
        base: this.baseOf(round),
        items: members.map(({ key }) => key),
        round,
      });
      return events.reduce(
        (withEvents, event) => withEvents.withRoundEvent({ event, round: id }),
        current,
      );
    }, LedgerRecord.of(record)).data;
  }
}
