import { Lazy } from '../base/index.mts';

/**
 * Computes a value once for each key, on the first read of that key.
 */
export class KeyedLazy<Value> {
  readonly #compute: (key: string) => Value;
  readonly #entries = new Map<string, Lazy<Value>>();

  private constructor(compute: (key: string) => Value) {
    this.#compute = compute;
  }

  public static of<Value>(compute: (key: string) => Value): KeyedLazy<Value> {
    return new KeyedLazy(compute);
  }

  public valueAt(key: string): Value {
    const entry = this.#entries.get(key) ?? new Lazy(() => this.#compute(key));
    this.#entries.set(key, entry);
    return entry.value;
  }
}
