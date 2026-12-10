import type { Quantity } from '@larder/units';
import { add, subtract } from '@larder/units';

import type { PantryItem } from './item.mts';

export const restock = (item: PantryItem, delta: Quantity): PantryItem => ({
  ...item,
  stock: add(item.stock, delta),
});

export const consume = (item: PantryItem, delta: Quantity): PantryItem => ({
  ...item,
  stock: subtract(item.stock, delta),
});
