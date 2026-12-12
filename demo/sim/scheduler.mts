/**
 * Describes what a process waits on before it runs again: a span of run seconds, or a condition.
 */
export type Wait = { seconds: number } | { until: () => boolean };

export type Process = Generator<Wait, void, void>;

export interface Handle {
  readonly done: boolean;
}

interface Entry {
  done: boolean;
  generator: Process;
  order: number;
  until: (() => boolean) | null;
  wakeAt: null | number;
}

export const wait = (seconds: number): Extract<Wait, { seconds: number }> => ({
  seconds: Math.max(0, seconds),
});

export const until = (condition: () => boolean): Extract<Wait, { until: () => boolean }> => ({
  until: condition,
});

/**
 * Schedules generator processes as discrete events. Ties at one instant run in spawn order, so
 * a run is the same for the same inputs.
 */
export class Scheduler {
  public get idle(): boolean {
    return this.#entries.length === 0;
  }

  public get now(): number {
    return this.#now;
  }
  #entries: Entry[] = [];
  #now = 0;
  #order = 0;

  /**
   * Runs every process due up to `target`, then sets the clock to it.
   */
  public advance(target: number): void {
    for (;;) {
      this.#wakeReady();
      const next = this.#nextDue(target);
      if (next === null) {
        break;
      }
      this.#now = Math.max(this.#now, next.wakeAt ?? this.#now);
      this.#step(next);
    }
    this.#now = Math.max(this.#now, target);
  }

  public spawn(generator: Process): Handle {
    const entry: Entry = {
      done: false,
      generator,
      order: this.#order,
      until: null,
      wakeAt: this.#now,
    };
    this.#order += 1;
    this.#entries.push(entry);
    return entry;
  }

  #nextDue(target: number): Entry | null {
    let best: Entry | null = null;
    for (const entry of this.#entries) {
      if (entry.wakeAt === null || entry.wakeAt > target) {
        continue;
      }
      if (
        best === null ||
        entry.wakeAt < (best.wakeAt ?? Infinity) ||
        (entry.wakeAt === best.wakeAt && entry.order < best.order)
      ) {
        best = entry;
      }
    }
    return best;
  }

  #step(entry: Entry): void {
    const result = entry.generator.next();
    if (result.done === true) {
      entry.done = true;
      this.#entries = this.#entries.filter(other => other !== entry);
      return;
    }
    const request = result.value;
    if ('seconds' in request) {
      entry.wakeAt = this.#now + request.seconds;
      return;
    }
    entry.wakeAt = null;
    entry.until = request.until;
  }

  #wakeReady(): void {
    for (const entry of this.#entries) {
      if (entry.until?.() === true) {
        entry.until = null;
        entry.wakeAt = this.#now;
      }
    }
  }
}
