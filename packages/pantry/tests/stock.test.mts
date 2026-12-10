import { describe, expect, it } from 'vitest';
import type { Quantity } from '@larder/units';
import { money, quantity } from '@larder/units';

import type { PantryItem } from '../src/item.mts';

import { consume, restock } from '../src/stock.mts';

const Item: PantryItem = {
  caseSize: 12,
  id: 'flour',
  name: 'Flour',
  stock: quantity(2, 'kg'),
  threshold: quantity(1, 'kg'),
  unitPrice: money(250, 'USD'),
};

describe('restock', () => {
  it.each<[string, Quantity, Quantity]>([
    ['the same unit', quantity(1, 'kg'), quantity(3, 'kg')],
    ['another unit of the dimension', quantity(500, 'g'), quantity(2.5, 'kg')],
  ])('adds stock in %s', (_label, delta, stock) => {
    expect(restock(Item, delta)).toStrictEqual({ ...Item, stock });
  });

  it('leaves the original item untouched', () => {
    restock(Item, quantity(1, 'kg'));
    expect(Item.stock).toStrictEqual(quantity(2, 'kg'));
  });
});

describe('consume', () => {
  it.each<[string, Quantity, Quantity]>([
    ['the same unit', quantity(1, 'kg'), quantity(1, 'kg')],
    ['another unit of the dimension', quantity(500, 'g'), quantity(1.5, 'kg')],
    ['more than is in stock', quantity(5, 'kg'), quantity(0, 'kg')],
  ])('removes stock in %s', (_label, delta, stock) => {
    expect(consume(Item, delta)).toStrictEqual({ ...Item, stock });
  });

  it('leaves the original item untouched', () => {
    consume(Item, quantity(1, 'kg'));
    expect(Item.stock).toStrictEqual(quantity(2, 'kg'));
  });
});
