import { describe, expect, it } from 'vitest';
import { money, quantity } from '@larder/units';

import type { PantryItem } from '../src/item.mts';
import type { StockLevel } from '../src/stock-level.mts';

import { stockLevelOf } from '../src/stock-level.mts';

const Item: PantryItem = {
  caseSize: 12,
  id: 'flour',
  name: 'Flour',
  stock: quantity(2, 'kg'),
  threshold: quantity(1, 'kg'),
  unitPrice: money(250, 'USD'),
};

describe('stockLevelOf', () => {
  it.each<[string, PantryItem, StockLevel]>([
    ['stock above the threshold', Item, { label: '2 kg', status: 'ok' }],
    [
      'stock below the threshold',
      { ...Item, stock: quantity(0.5, 'kg') },
      { label: '0.5 kg', status: 'low' },
    ],
    ['no stock', { ...Item, stock: quantity(0, 'kg') }, { label: '0 kg', status: 'out' }],
    [
      'stock below a threshold in another unit',
      { ...Item, stock: quantity(0.4, 'kg'), threshold: quantity(500, 'g') },
      { label: '0.4 kg', status: 'low' },
    ],
  ])('reads %s', (_label, item, expected) => {
    expect(stockLevelOf(item)).toStrictEqual(expected);
  });
});
