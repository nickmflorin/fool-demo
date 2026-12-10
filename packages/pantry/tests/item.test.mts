import { describe, expect, it } from 'vitest';
import { money, quantity } from '@larder/units';

import type { PantryItem } from '../src/item.mts';

import { InvalidItemError } from '../src/errors.mts';
import { pantryItem } from '../src/item.mts';

const ValidItem: PantryItem = {
  caseSize: 12,
  id: 'flour',
  name: 'Flour',
  stock: quantity(2, 'kg'),
  threshold: quantity(1, 'kg'),
  unitPrice: money(250, 'USD'),
};

describe('pantryItem', () => {
  it.each<[string, PantryItem]>([
    ['a valid item', ValidItem],
    [
      'a stock and a threshold in different units of one dimension',
      { ...ValidItem, threshold: quantity(500, 'g') },
    ],
    ['an item with an expiry date', { ...ValidItem, expiresOn: '2026-12-31' }],
  ])('returns %s as it was given', (_label, item) => {
    expect(pantryItem(item)).toStrictEqual(item);
  });

  it.each<[string, Partial<PantryItem>, string]>([
    ['an empty id', { id: '' }, 'the id is empty'],
    ['a blank id', { id: '   ' }, 'the id is empty'],
    ['an empty name', { name: '' }, 'the name is empty'],
    ['a blank name', { name: ' ' }, 'the name is empty'],
    ['a zero case size', { caseSize: 0 }, 'the case size is not a positive integer'],
    ['a negative case size', { caseSize: -3 }, 'the case size is not a positive integer'],
    ['a fractional case size', { caseSize: 1.5 }, 'the case size is not a positive integer'],
    [
      'a threshold of another dimension',
      { threshold: quantity(1, 'l') },
      'the stock and the threshold differ in dimension',
    ],
  ])('rejects %s', (_label, overrides, reason) => {
    const attempt = (): PantryItem => pantryItem({ ...ValidItem, ...overrides });
    expect(attempt).toThrow(InvalidItemError);
    expect(attempt).toThrow(reason);
  });
});
