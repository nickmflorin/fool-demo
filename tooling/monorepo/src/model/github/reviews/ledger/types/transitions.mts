import type { ItemMove } from '../transitions.mts';
import type { HistoryEventBase, LedgerChangesData } from './items.mts';
import type {
  ClosedStatus,
  HistoryEvent,
  ItemKey,
  PendingItem,
  PendingStatus,
  Round,
} from './record.mts';
import type { DateTime } from 'luxon';

/**
 * Defines the ledger changes a move applies to, with the clock and the session that make it.
 */
export interface LedgerContext {
  readonly changes: LedgerChangesData;
  readonly now: () => DateTime;
  readonly sessionId: string;
}

/**
 * Defines what a move knows about one round when it decides the events to record there.
 */
export interface RoundEventContext {
  readonly base: HistoryEventBase;
  readonly items: readonly ItemKey[];
  readonly round: Round;
}

/**
 * Defines how a move decides the history events it records on one round.
 */
export type EventsOf = (context: RoundEventContext) => readonly HistoryEvent[];

/**
 * Defines the items a move touched and the events it records on each of their rounds.
 */
export interface EventsPerRound {
  readonly eventsOf: EventsOf;
  readonly items: readonly PendingItem[];
}

/**
 * Defines a move that keeps items pending and gives each a new status.
 */
export interface StatusMove {
  readonly eventsOf: EventsOf;
  readonly items: readonly ItemKey[];
  readonly move: ItemMove;
  readonly statusOf: (item: PendingItem) => PendingStatus;
}

/**
 * Defines a move that closes pending items.
 */
export interface ClosingMove {
  readonly eventsOf: EventsOf;
  readonly items: readonly ItemKey[];
  readonly move: ItemMove;
  readonly removesBody: boolean;
  readonly statusOf: (item: PendingItem) => ClosedStatus;
}
