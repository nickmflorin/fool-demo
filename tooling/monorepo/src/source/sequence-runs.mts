interface Sequences<T> {
  readonly after: readonly T[];
  readonly before: readonly T[];
}

interface RunOptions<T> {
  readonly keyOf: (item: T) => string;
}

/**
 * Defines one stretch of two compared sequences, as {@link sequenceRunsOf} returns it.
 */
export type Run<T> =
  | {
      readonly added: readonly T[];
      readonly item?: never;
      readonly kind: 'gap';
      readonly removed: readonly T[];
    }
  | { readonly added?: never; readonly item: T; readonly kind: 'equal'; readonly removed?: never };

const lcsTableOf = <T,>({ after, before }: Sequences<T>, { keyOf }: RunOptions<T>): number[][] => {
  const table = Array.from({ length: before.length + 1 }, () =>
    Array.from({ length: after.length + 1 }, () => 0),
  );
  for (let row = before.length - 1; row >= 0; row -= 1) {
    for (let column = after.length - 1; column >= 0; column -= 1) {
      table[row][column] =
        keyOf(before[row]) === keyOf(after[column])
          ? table[row + 1][column + 1] + 1
          : Math.max(table[row + 1][column], table[row][column + 1]);
    }
  }
  return table;
};

/**
 * Splits two sequences into the items they share, matched by key, and the gaps of removed and
 * added items between them, in order.
 */
export const sequenceRunsOf = <T,>(
  { after, before }: Sequences<T>,
  { keyOf }: RunOptions<T>,
): Run<T>[] => {
  let prefix = 0;
  while (
    prefix < before.length &&
    prefix < after.length &&
    keyOf(before[prefix]) === keyOf(after[prefix])
  ) {
    prefix += 1;
  }
  let suffix = 0;
  while (
    suffix < before.length - prefix &&
    suffix < after.length - prefix &&
    keyOf(before[before.length - 1 - suffix]) === keyOf(after[after.length - 1 - suffix])
  ) {
    suffix += 1;
  }
  const middle = {
    after: after.slice(prefix, after.length - suffix),
    before: before.slice(prefix, before.length - suffix),
  };
  const table = lcsTableOf(middle, { keyOf });
  const runs: Run<T>[] = before.slice(0, prefix).map((item): Run<T> => ({ item, kind: 'equal' }));
  let removed: T[] = [];
  let added: T[] = [];

  const flush = (): void => {
    if (removed.length > 0 || added.length > 0) {
      runs.push({ added, kind: 'gap', removed });
      removed = [];
      added = [];
    }
  };

  let row = 0;
  let column = 0;
  while (row < middle.before.length || column < middle.after.length) {
    if (
      row < middle.before.length &&
      column < middle.after.length &&
      keyOf(middle.before[row]) === keyOf(middle.after[column])
    ) {
      flush();
      runs.push({ item: middle.before[row], kind: 'equal' });
      row += 1;
      column += 1;
    } else if (
      column >= middle.after.length ||
      (row < middle.before.length && table[row + 1][column] >= table[row][column + 1])
    ) {
      removed.push(middle.before[row]);
      row += 1;
    } else {
      added.push(middle.after[column]);
      column += 1;
    }
  }
  flush();
  return [
    ...runs,
    ...before.slice(before.length - suffix).map((item): Run<T> => ({ item, kind: 'equal' })),
  ];
};
