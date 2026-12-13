import { describe, expect, it } from 'vitest';
import { money, quantity } from '@larder/units';

import type { PantryItem } from '../src/item.mts';

import { InvalidExpiryWindowError } from '../src/errors.mts';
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
    ['the start day', { ...Item, expiresOn: '2026-03-01' }, true],
    ['a day inside the window', { ...Item, expiresOn: '2026-03-04' }, true],
    ['the last day of the window', { ...Item, expiresOn: '2026-03-08' }, true],
    ['the day after the window', { ...Item, expiresOn: '2026-03-09' }, false],
    ['the day before the start day', { ...Item, expiresOn: '2026-02-28' }, false],
    ['a long-expired date', { ...Item, expiresOn: '2025-01-01' }, false],
    ['no date', Item, false],
  ])('reads %s for 7 days from 2026-03-01', (_label, item, expected) => {
    expect(expiresWithin(item, '2026-03-01', 7)).toBe(expected);
  });

  it.each<[string, number]>([
    ['0 days', 0],
    ['7 days', 7],
    ['365 days', 365],
  ])('never matches an undated item for %s', (_label, days) => {
    expect(expiresWithin(Item, '2026-03-01', days)).toBe(false);
  });

  it('counts a window of 0 days as the start day alone', () => {
    expect(expiresWithin({ ...Item, expiresOn: '2026-03-01' }, '2026-03-01', 0)).toBe(true);
  });

  it.each<[string, string, number]>([
    ['a malformed start day', 'not-a-day', 7],
    ['a month that does not exist', '2026-13-01', 7],
    ['a day count that is not a number', '2026-03-01', Number.NaN],
    ['a negative day count', '2026-03-01', -1],
    ['a fractional day count', '2026-03-01', 1.5],
  ])('refuses %s, whether or not the item has an expiry date', (_label, from, days) => {
    expect(() => expiresWithin(Item, from, days)).toThrow(InvalidExpiryWindowError);
    expect(() => expiresWithin({ ...Item, expiresOn: '2026-03-02' }, from, days)).toThrow(
      InvalidExpiryWindowError,
    );
  });

  it('carries the window across a month boundary', () => {
    expect(expiresWithin({ ...Item, expiresOn: '2026-03-02' }, '2026-02-25', 5)).toBe(true);
  });
});
