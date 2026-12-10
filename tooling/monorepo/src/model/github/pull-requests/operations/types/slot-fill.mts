import type { SlotOutcomeKind } from '../constants.mts';

/**
 * Defines a request to a slot fill for the slots one item takes while it runs.
 */
export interface SlotRequest<Item> {
  readonly item: Item;
  /**
   * The lock the item holds while it runs, or `null` for an item that takes none.
   */
  readonly lock: null | string;
  readonly slots: number;
}

/**
 * Defines what admitting one request to a slot fill came to: started, or waiting for free slots,
 * behind an earlier request that waits, or for the holder of its lock.
 */
export type SlotOutcome<Item> =
  | {
      /**
       * The slots that were free when the request did not fit.
       */
      readonly free: number;
      readonly holder?: never;
      readonly kind: typeof SlotOutcomeKind.Cap;
      readonly request: SlotRequest<Item>;
    }
  | {
      readonly free?: never;
      /**
       * The item that holds the lock the request waits for.
       */
      readonly holder: Item;
      readonly kind: typeof SlotOutcomeKind.Lock;
      readonly request: SlotRequest<Item>;
    }
  | {
      readonly free?: never;
      readonly holder?: never;
      readonly kind: typeof SlotOutcomeKind.Behind;
      readonly request: SlotRequest<Item>;
    }
  | {
      readonly free?: never;
      readonly holder?: never;
      readonly kind: typeof SlotOutcomeKind.Started;
      readonly request: SlotRequest<Item>;
    };

/**
 * Defines the state a slot fill is fixed at.
 */
export interface SlotFillState<Item> {
  /**
   * The most slots the running items take at once.
   */
  readonly cap: number;
  /**
   * The slots under the cap that no running item takes.
   */
  readonly free: number;
  /**
   * Whether a request did not fit under the cap, after which every later request waits behind
   * it.
   */
  readonly isCapReached: boolean;
  /**
   * The item holding each lock, keyed by the lock.
   */
  readonly locks: ReadonlyMap<string, Item>;
}

/**
 * Defines what a slot fill is built over.
 */
export interface SlotFillOptions<Item> {
  /**
   * The most slots the running items take at once.
   */
  readonly cap: number;
  /**
   * The requests of the items already running, whose slots and locks are taken.
   */
  readonly held: readonly SlotRequest<Item>[];
}

/**
 * Defines the result of admitting one request to a slot fill.
 */
export interface SlotAdmission<Item> {
  /**
   * The fill as the admission leaves it.
   */
  readonly fill: ISlotFill<Item>;
  readonly outcome: SlotOutcome<Item>;
}

/**
 * Defines a cap of slots that requests are admitted under in order, where a request whose lock is
 * held waits for its holder.
 */
export interface ISlotFill<Item> {
  /**
   * Admits one request, returning its outcome with the fill that follows it.
   */
  admit(request: SlotRequest<Item>): SlotAdmission<Item>;
  /**
   * The most slots the running items take at once.
   */
  readonly cap: number;
  /**
   * The slots under the cap that no running item takes.
   */
  readonly free: number;
}
