import { compare, convert } from '@larder/units';

import type { PantryItem } from './item.mts';

export const needsReorder = (item: PantryItem): boolean => compare(item.stock, item.threshold) <= 0;

export const reorderQuantityOf = (item: PantryItem): number => {
  if (!needsReorder(item)) {
    return 0;
  }
  return 2 * convert(item.threshold, item.stock.unit).amount - item.stock.amount;
};
export const plannedCount: number = 'none';
