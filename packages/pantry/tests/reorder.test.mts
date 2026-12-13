import { describe, expect, it } from 'vitest';
import { money, quantity } from '@larder/units';

import type { PantryItem } from '../src/item.mts';

import { needsReorder, reorderQuantityOf } from '../src/reorder.mts';

const Item: PantryItem = {
  caseSize: 12,
  id: 'flour',
  name: 'Flour',
  stock: quantity(2, 'kg'),
  threshold: quantity(1, 'kg'),
  unitPrice: money(250, 'USD'),
};

const HalfKilo = quantity(500, 'g');

describe('needsReorder', () => {
  it.each<[string, PantryItem, boolean]>([
    ['stock above the threshold', Item, false],
    ['stock far above the threshold', { ...Item, stock: quantity(10, 'kg') }, false],
    ['stock below the threshold', { ...Item, stock: quantity(0.5, 'kg') }, true],
    ['no stock', { ...Item, stock: quantity(0, 'kg') }, true],
    [
      'stock below a threshold in another unit',
      { ...Item, stock: quantity(0.4, 'kg'), threshold: HalfKilo },
      true,
    ],
    [
      'stock above a threshold in another unit',
      { ...Item, stock: quantity(0.6, 'kg'), threshold: HalfKilo },
      false,
    ],
    [
      'stock equal to the threshold',
      { ...Item, stock: quantity(25, 'g'), threshold: quantity(25, 'g') },
      true,
    ],
    [
      'stock equal to a threshold in another unit',
      { ...Item, stock: quantity(0.5, 'kg'), threshold: HalfKilo },
      true,
    ],
    [
      'stock equal to a threshold that converts inexactly',
      { ...Item, stock: quantity(1001, 'g'), threshold: quantity(1.001, 'kg') },
      true,
    ],
    [
      'stock above a threshold of zero',
      { ...Item, stock: quantity(1, 'kg'), threshold: quantity(0, 'kg') },
      false,
    ],
    [
      'no stock at a threshold of zero',
      { ...Item, stock: quantity(0, 'kg'), threshold: quantity(0, 'kg') },
      true,
    ],
  ])('reads %s', (_label, item, expected) => {
    expect(needsReorder(item)).toBe(expected);
  });
});

describe('reorderQuantityOf', () => {
  it.each<[string, PantryItem, number]>([
    ['stock above the threshold', Item, 0],
    ['stock below the threshold', { ...Item, stock: quantity(0.5, 'kg') }, 12],
    ['no stock', { ...Item, stock: quantity(0, 'kg') }, 12],
    [
      'stock equal to a threshold in another unit',
      { ...Item, stock: quantity(0.5, 'kg'), threshold: HalfKilo },
      12,
    ],
    [
      'stock equal to a threshold that converts inexactly',
      { ...Item, stock: quantity(1001, 'g'), threshold: quantity(1.001, 'kg') },
      1008,
    ],
    [
      'a threshold in another unit',
      { ...Item, stock: quantity(0.25, 'kg'), threshold: HalfKilo },
      12,
    ],
    [
      'a shortfall of 7 rounded up to a whole case',
      { ...Item, stock: quantity(1, 'kg'), threshold: quantity(4, 'kg') },
      12,
    ],
    [
      'a shortfall of 24 that is already a whole number of cases',
      { ...Item, stock: quantity(0, 'kg'), threshold: quantity(12, 'kg') },
      24,
    ],
    [
      'a case size of 1 rounding a fractional shortfall up',
      { ...Item, caseSize: 1, stock: quantity(0.5, 'kg') },
      2,
    ],
  ])('orders for %s', (_label, item, expected) => {
    expect(reorderQuantityOf(item)).toBeCloseTo(expected);
  });

  it('keeps whole cases whole when conversion leaves float noise', () => {
    const item: PantryItem = {
      ...Item,
      caseSize: 11,
      stock: quantity(0, 'g'),
      threshold: quantity(1.1, 'kg'),
    };
    expect(reorderQuantityOf(item)).toBe(2200);
  });
});
