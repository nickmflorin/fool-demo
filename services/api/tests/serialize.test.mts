import { describe, expect, it } from 'vitest';
import { money, quantity } from '@larder/units';
import { pantryItem } from '@larder/pantry';

import { serializeItem } from '../src/serialize.mts';

const Flour = pantryItem({
  caseSize: 10,
  expiresOn: '2027-01-01',
  id: 'flour',
  name: 'Plain flour',
  stock: quantity(1.5, 'kg'),
  threshold: quantity(1, 'kg'),
  unitPrice: money(250, 'USD'),
});

describe('serializeItem', () => {
  it('turns an item into the wire shape with formatted quantities and price', () => {
    expect(serializeItem(Flour)).toStrictEqual({
      caseSize: 10,
      expiresOn: '2027-01-01',
      id: 'flour',
      name: 'Plain flour',
      needsReorder: false,
      stock: '1.5 kg',
      stockStatus: 'ok',
      threshold: '1 kg',
      unitPrice: '$2.50',
    });
  });

  it.each<[string, number, string]>([
    ['stock above the threshold', 1.5, 'ok'],
    ['stock below the threshold', 0.5, 'low'],
  ])('reports stockStatus for %s', (_label, amount, expected) => {
    const item = pantryItem({ ...Flour, stock: quantity(amount, 'kg') });
    expect(serializeItem(item).stockStatus).toBe(expected);
  });

  it.each<[string, number, boolean]>([
    ['stock above the threshold', 1.5, false],
    ['stock below the threshold', 0.5, true],
  ])('reports needsReorder for %s', (_label, amount, expected) => {
    const item = pantryItem({ ...Flour, stock: quantity(amount, 'kg') });
    expect(serializeItem(item).needsReorder).toBe(expected);
  });

  it('leaves expiresOn undefined when the item has no expiry date', () => {
    const item = pantryItem({ ...Flour, expiresOn: undefined });
    expect(serializeItem(item).expiresOn).toBeUndefined();
  });
});
