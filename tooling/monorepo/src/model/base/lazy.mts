type LazyState<T> =
  | { readonly compute: () => T; readonly computed: false }
  | { readonly computed: true; readonly value: T };

/**
 * Computes a value on its first read and keeps it, so a read that costs something, a file or a
 * parse, runs once for the object that owns it.
 *
 * A computation that throws is not kept, so the next read tries again and throws the same way.
 */
export class Lazy<T> {
  #state: LazyState<T>;

  public constructor(compute: () => T) {
    this.#state = { compute, computed: false };
  }

  public get value(): T {
    const state = this.#state;
    if (state.computed) {
      return state.value;
    }
    const value = state.compute();
    this.#state = { computed: true, value };
    return value;
  }

  /**
   * Narrows a value that is either deferred or already in hand to the deferred case.
   */
  public static isLazy<T>(value: Lazy<T> | T): value is Lazy<T> {
    return value instanceof Lazy;
  }
}
