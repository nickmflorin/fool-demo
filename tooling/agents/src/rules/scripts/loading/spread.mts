import type { Spread } from './measure.mts';

const percentile = (values: readonly number[], share: number): number =>
  values.toSorted((left, right) => left - right).at(Math.floor((values.length - 1) * share)) ?? 0;

/**
 * Summarizes a list of values as its median, its 90th percentile and its maximum, each zero for an
 * empty list.
 *
 * @see {@link Spread.p90} for the percentile convention.
 */
export const spreadOf = (values: readonly number[]): Spread => ({
  max: Math.max(0, ...values),
  median: percentile(values, 0.5),
  p90: percentile(values, 0.9),
});

/**
 * Lists a spread's figures in table-cell order: the median, the 90th percentile and the maximum.
 */
export const spreadCells = (spread: Spread): number[] => [spread.median, spread.p90, spread.max];
