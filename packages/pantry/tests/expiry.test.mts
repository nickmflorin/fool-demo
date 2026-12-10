import { describe, expect, it } from 'vitest';
import { money, quantity } from '@larder/units';

import type { PantryItem } from '../src/item.mts';

import { isExpired } from '../src/expiry.mts';

const Item: PantryItem = {
  caseSize: 12,
  id: 'flour',
  name: 'Flour',
  stock: quantity(2, 'kg'),
  threshold: quantity(1, 'kg'),
  unitPrice: money(250, 'USD'),
};

describe('isExpired', () => {
  it.each<[string, PantryItem, boolean]>([
    ['a date before today', { ...Item, expiresOn: '2026-12-09' }, true],
    ['today', { ...Item, expiresOn: '2026-12-10' }, false],
    ['a date after today', { ...Item, expiresOn: '2026-12-11' }, false],
    ['no date', Item, false],
  ])('reads %s', (_label, item, expected) => {
    expect(isExpired(item, '2026-12-10')).toBe(expected);
  });
});
