/**
 * Generates a seeded random sequence (mulberry32), so one seed always plays the same run.
 */
export class Rng {
  #state: number;

  private constructor(seed: number) {
    this.#state = seed >>> 0;
  }

  public static of(seed: number): Rng {
    return new Rng(seed * 2654435761);
  }

  /**
   * Returns a duration around `base`, between 75% and 125% of it.
   */
  public around(base: number): number {
    return base * (0.75 + this.next() * 0.5);
  }

  public chance(probability: number): boolean {
    return this.next() < probability;
  }

  /**
   * Returns a whole number from `low` to `high`, both included.
   */
  public int(low: number, high: number): number {
    return low + Math.floor(this.next() * (high - low + 1));
  }

  public next(): number {
    this.#state = (this.#state + 0x6d2b79f5) >>> 0;
    let value = this.#state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  }

  public pick<T>(items: readonly T[]): T {
    const item = items[Math.floor(this.next() * items.length)];
    if (item === undefined) {
      throw new Error('Nothing to pick from.');
    }
    return item;
  }

  public sha(): string {
    return Array.from({ length: 7 }, () => Math.floor(this.next() * 16).toString(16)).join('');
  }

  public shuffled<T>(items: readonly T[]): T[] {
    const copy = [...items];
    for (let index = copy.length - 1; index > 0; index -= 1) {
      const other = Math.floor(this.next() * (index + 1));
      const held = copy[index] as T;
      copy[index] = copy[other] as T;
      copy[other] = held;
    }
    return copy;
  }
}
