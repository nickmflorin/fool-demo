import type { PantryItem } from './item.mts';

const addDays = (iso: string, days: number): string => {
  const parts: unknown = iso.split('-').map(Number);
  const [year, month, day] = parts as readonly [number, number, number];
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
};

export const isExpired = (item: PantryItem, today: string): boolean =>
  item.expiresOn !== undefined && item.expiresOn < today;

export const expiresWithin = (item: PantryItem, today: string, days: number): boolean => {
  if (item.expiresOn === undefined || isExpired(item, today)) {
    return false;
  }
  return item.expiresOn < addDays(today, days);
};
