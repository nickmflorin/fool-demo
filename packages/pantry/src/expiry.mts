import type { PantryItem } from './item.mts';

export const isExpired = (item: PantryItem, today: string): boolean =>
  item.expiresOn !== undefined && item.expiresOn < today;
