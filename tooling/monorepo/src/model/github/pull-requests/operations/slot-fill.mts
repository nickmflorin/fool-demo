import type {
  ISlotFill,
  SlotAdmission,
  SlotFillOptions,
  SlotFillState,
  SlotRequest,
} from './types/index.mts';

import { SlotOutcomeKind } from './constants.mts';

/**
 * Admits requests for slots under a cap, in the order they arrive, and keeps two requests that
 * take the same lock from running at once.
 */
export class SlotFill<Item> implements ISlotFill<Item> {
  readonly #state: SlotFillState<Item>;

  private constructor(state: SlotFillState<Item>) {
    this.#state = state;
  }

  public get cap(): number {
    return this.#state.cap;
  }

  public get free(): number {
    return this.#state.free;
  }

  #take(request: SlotRequest<Item>, locks: ReadonlyMap<string, Item>): SlotAdmission<Item> {
    if (this.#state.isCapReached) {
      return { fill: this, outcome: { kind: SlotOutcomeKind.Behind, request } };
    }
    if (request.slots > this.#state.free) {
      return {
        fill: new SlotFill({ ...this.#state, isCapReached: true }),
        outcome: { free: this.#state.free, kind: SlotOutcomeKind.Cap, request },
      };
    }
    return {
      fill: new SlotFill({ ...this.#state, free: this.#state.free - request.slots, locks }),
      outcome: { kind: SlotOutcomeKind.Started, request },
    };
  }

  /**
   * Builds a fill under the cap whose held requests already take their slots and their locks.
   */
  public static over<Item>({ cap, held }: SlotFillOptions<Item>): SlotFill<Item> {
    return new SlotFill({
      cap,
      free: Math.max(0, cap - held.reduce((total, { slots }) => total + slots, 0)),
      isCapReached: false,
      locks: new Map(
        held.flatMap(({ item, lock }) => (lock === null ? [] : [[lock, item] as const])),
      ),
    });
  }

  public admit(request: SlotRequest<Item>): SlotAdmission<Item> {
    if (request.lock === null) {
      return this.#take(request, this.#state.locks);
    }
    const holder = this.#state.locks.get(request.lock);
    if (holder !== undefined) {
      return { fill: this, outcome: { holder, kind: SlotOutcomeKind.Lock, request } };
    }
    return this.#take(request, new Map([...this.#state.locks, [request.lock, request.item]]));
  }
}
