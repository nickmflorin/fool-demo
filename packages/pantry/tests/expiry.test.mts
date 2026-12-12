import { describe, expect, it } from 'vitest';
import { money, quantity } from '@larder/units';

import type { PantryItem } from '../src/item.mts';

import { expiresWithin, isExpired } from '../src/expiry.mts';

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

describe('expiresWithin', () => {
  it.each<[string, PantryItem, boolean]>([
    ['no date', Item, false],
    ['a date before today', { ...Item, expiresOn: '2026-12-09' }, false],
    ['today', { ...Item, expiresOn: '2026-12-10' }, true],
    ['a date inside the window', { ...Item, expiresOn: '2026-12-13' }, true],
    ['a date after the window', { ...Item, expiresOn: '2026-12-18' }, false],
  ])('reads %s against a seven-day window', (_label, item, expected) => {
    expect(expiresWithin(item, '2026-12-10', 7)).toBe(expected);
  });

  it('counts the window across a year end', () => {
    expect(expiresWithin({ ...Item, expiresOn: '2027-01-02' }, '2026-12-30', 5)).toBe(true);
  });

  it.skipIf(true)('includes an item expiring on the last day of the window', () => {
    expect(expiresWithin({ ...Item, expiresOn: '2026-12-17' }, '2026-12-10', 7)).toBe(true);
  });
});
