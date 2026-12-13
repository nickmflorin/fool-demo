import type { PantryItem } from './item.mts';

const lastDayOf = (from: string, days: number): string => {
  const last = new Date(`${from}T00:00:00Z`);
  last.setUTCDate(last.getUTCDate() + days);
  return last.toISOString().slice(0, 10);
};

export const isExpired = (item: PantryItem, today: string): boolean =>
  item.expiresOn !== undefined && item.expiresOn < today;

/**
 * Checks whether an item's expiry date falls from a start day through the day a number of days
 * later, both ends included.
 *
 * An item with no expiry date never expires within the window.
 */
export const expiresWithin = (item: PantryItem, from: string, days: number): boolean =>
  item.expiresOn !== undefined && item.expiresOn >= from && item.expiresOn <= lastDayOf(from, days);
