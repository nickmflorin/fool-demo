const ListSeparator = ',';

/**
 * Splits a comma separated value into its trimmed, non-empty items.
 */
export const commaList = (value: string): string[] =>
  value
    .split(ListSeparator)
    .map(item => item.trim())
    .filter(item => item !== '');

/**
 * Accumulates every occurrence of a repeated flag, each value kept whole.
 */
export const collectedValues = (value: string, previous?: readonly string[]): string[] => [
  ...(previous ?? []),
  value,
];

/**
 * Accumulates the comma separated items of every occurrence of a repeated flag.
 */
export const collectedList = (value: string, previous?: readonly string[]): string[] => [
  ...(previous ?? []),
  ...commaList(value),
];
