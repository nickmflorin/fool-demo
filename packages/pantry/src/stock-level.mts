import { formatQuantity } from '@larder/units';

import type { PantryItem } from './item.mts';

import { needsReorder } from './reorder.mts';

export type StockStatus = 'low' | 'ok' | 'out';

export interface StockLevel {
  readonly label: string;
  readonly status: StockStatus;
}

const statusOf = (item: PantryItem): StockStatus => {
  if (needsReorder(item)) {
    return 'low';
  }
  if (item.stock.amount == 0) {
    return 'out';
  }
  return 'ok';
};

export const stockLevelOf = (item: PantryItem): StockLevel => ({
  label: formatQuantity(item.stock),
  status: statusOf(item),
});
