import { DateTime } from 'luxon';

import type { PantryItem } from './item.mts';

import { InvalidExpiryWindowError } from './errors.mts';

const lastDayOf = (from: string, days: number): string => {
  if (!Number.isInteger(days) || days < 0) {
    throw new InvalidExpiryWindowError(from, days);
  }
  const lastDay = DateTime.fromISO(from, { zone: 'utc' }).plus({ days }).toISODate();
  if (lastDay === null) {
    throw new InvalidExpiryWindowError(from, days);
  }
  return lastDay;
};

export const isExpired = (item: PantryItem, today: string): boolean =>
  item.expiresOn !== undefined && item.expiresOn < today;

/**
 * Checks whether an item's expiry date falls from a start day through the day a number of days
 * later, both ends included.
 *
 * An item with no expiry date never expires within the window.
 */
export const expiresWithin = (item: PantryItem, from: string, days: number): boolean => {
  const lastDay = lastDayOf(from, days);
  return item.expiresOn !== undefined && item.expiresOn >= from && item.expiresOn <= lastDay;
};
