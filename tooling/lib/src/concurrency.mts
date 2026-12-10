/**
 * Defines how many calls {@link mapConcurrently} keeps running at once.
 */
export interface MapConcurrentlyOptions {
  readonly limit: number;
}

/**
 * Maps items through an asynchronous function with at most `limit` calls running at once, and
 * returns the results in the order of the items.
 *
 * Rejects with a `RangeError` when `limit` is not a positive integer. Once one call rejects, no
 * worker starts another item.
 */
export const mapConcurrently = async <Item, Mapped>(
  items: readonly Item[],
  map: (item: Item) => Promise<Mapped>,
  { limit }: MapConcurrentlyOptions,
): Promise<Mapped[]> => {
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new RangeError(`mapConcurrently needs a positive integer limit, not ${limit}.`);
  }
  const pending = items.entries();
  const mapped: Mapped[] = [];
  let failed = false;

  const drain = async (): Promise<void> => {
    for (const [index, item] of pending) {
      if (failed) {
        return;
      }
      mapped[index] = await map(item).catch((error: unknown) => {
        failed = true;
        throw error;
      });
    }
  };

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, drain));
  return mapped;
};

/**
 * Defines the request {@link workerLimitOf} resolves a limit from.
 */
export interface WorkerLimitOfOptions {
  /**
   * The count the limit falls back to where no valid count is requested.
   */
  readonly cores: number;
  /**
   * The name of the environment variable the request was read from.
   */
  readonly name: string;
  /**
   * The variable's raw value, or `undefined` where the variable is unset.
   */
  readonly requested: string | undefined;
}

/**
 * Defines how many tasks {@link workerLimitOf} lets run at once.
 */
export interface WorkerLimit {
  readonly limit: number;
  /**
   * The line reporting a rejected request, or `null` where the request was accepted or absent.
   */
  readonly warning: null | string;
}

const WholeNumber = /^[1-9]\d*$/;

/**
 * Resolves how many tasks run at once from a machine's requested count, falling back to `cores`
 * where the request is unset, blank or not a whole number of 1 or more.
 *
 * The fastest count depends on the machine: measured, starting every task at once ran slower than
 * running them in sequence on a smaller machine, and was the fastest setting on a larger one. One
 * per core is therefore the fallback, and a request above the core count is honoured as given, with
 * no ceiling.
 */
export const workerLimitOf = ({ cores, name, requested }: WorkerLimitOfOptions): WorkerLimit => {
  const value = requested?.trim() ?? '';
  if (value === '') {
    return { limit: cores, warning: null };
  }
  if (WholeNumber.test(value) && Number.isSafeInteger(Number(value))) {
    return { limit: Number(value), warning: null };
  }
  return {
    limit: cores,
    warning: `${name} is "${value}", not a whole number of 1 or more; running one per core.`,
  };
};
