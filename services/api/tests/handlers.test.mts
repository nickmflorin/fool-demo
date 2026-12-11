import { describe, expect, it } from 'vitest';
import { money, quantity } from '@larder/units';
import type { PantryItem } from '@larder/pantry';
import { Pantry, pantryItem } from '@larder/pantry';

import { consumeItem, getItem, listItems, listLowStock, restockItem } from '../src/handlers.mts';

const Flour = pantryItem({
  caseSize: 10,
  expiresOn: '2027-01-01',
  id: 'flour',
  name: 'Plain flour',
  stock: quantity(1.5, 'kg'),
  threshold: quantity(1, 'kg'),
  unitPrice: money(250, 'USD'),
});

const Rice = pantryItem({
  caseSize: 6,
  expiresOn: '2027-02-01',
  id: 'rice',
  name: 'Brown rice',
  stock: quantity(0.5, 'kg'),
  threshold: quantity(1, 'kg'),
  unitPrice: money(320, 'USD'),
});

const FlourBody = {
  caseSize: 10,
  expiresOn: '2027-01-01',
  id: 'flour',
  name: 'Plain flour',
  needsReorder: false,
  stock: '1.5 kg',
  stockStatus: 'ok',
  threshold: '1 kg',
  unitPrice: '$2.50',
};

const RiceBody = {
  caseSize: 6,
  expiresOn: '2027-02-01',
  id: 'rice',
  name: 'Brown rice',
  needsReorder: true,
  stock: '0.5 kg',
  stockStatus: 'low',
  threshold: '1 kg',
  unitPrice: '$3.20',
};

class FailingPantry extends Pantry {
  override get(): PantryItem {
    throw new Error('storage failed');
  }
}

const pantryOf = (): Pantry => new Pantry([Flour, Rice]);

describe('listItems', () => {
  it('lists every item sorted by name', () => {
    expect(listItems(pantryOf())).toStrictEqual({
      body: [RiceBody, FlourBody],
      status: 200,
    });
  });
});

describe('getItem', () => {
  it('returns the serialized item', () => {
    expect(getItem(pantryOf(), 'flour')).toStrictEqual({ body: FlourBody, status: 200 });
  });

  it('answers 404 for an unknown id', () => {
    expect(getItem(pantryOf(), 'salt').status).toBe(404);
  });

  it('rethrows a failure it does not recognize', () => {
    expect(() => getItem(new FailingPantry(), 'flour')).toThrow('storage failed');
  });
});

describe('restockItem and consumeItem', () => {
  it.each<[string, unknown, string]>([
    ['restocking in the same unit', { amount: 2, unit: 'kg' }, '3.5 kg'],
    ['restocking in a smaller unit of the same dimension', { amount: 500, unit: 'g' }, '2 kg'],
  ])('updates the stock when %s', (_label, body, stock) => {
    const pantry = pantryOf();
    expect(restockItem(pantry, 'flour', body)).toStrictEqual({
      body: { ...FlourBody, stock },
      status: 200,
    });
    expect(pantry.get('flour').stock).toStrictEqual(quantity(Number.parseFloat(stock), 'kg'));
  });

  it('reduces the stock when consuming', () => {
    expect(consumeItem(pantryOf(), 'flour', { amount: 250, unit: 'g' })).toStrictEqual({
      body: { ...FlourBody, stock: '1.25 kg' },
      status: 200,
    });
  });

  it('clamps the stock at zero when consuming more than is held', () => {
    expect(consumeItem(pantryOf(), 'flour', { amount: 5, unit: 'kg' }).body).toMatchObject({
      needsReorder: true,
      stock: '0 kg',
    });
  });

  it.each<[string, unknown]>([
    ['no body object', null],
    ['a body that is not an object', 'two kilos'],
    ['a body with no fields', {}],
    ['an amount that is not a number', { amount: '2', unit: 'kg' }],
    ['a unit that is not known', { amount: 2, unit: 'lb' }],
    ['a unit that is not a string', { amount: 2, unit: 5 }],
  ])('answers 400 for %s', (_label, body) => {
    const expected = { body: { error: 'body must be { amount, unit }' }, status: 400 };
    expect(restockItem(pantryOf(), 'flour', body)).toStrictEqual(expected);
    expect(consumeItem(pantryOf(), 'flour', body)).toStrictEqual(expected);
  });

  it.each<[string, unknown]>([
    ['a negative amount', { amount: -1, unit: 'kg' }],
    ['a unit of another dimension', { amount: 1, unit: 'l' }],
  ])('answers 400 for %s', (_label, body) => {
    expect(restockItem(pantryOf(), 'flour', body).status).toBe(400);
    expect(consumeItem(pantryOf(), 'flour', body).status).toBe(400);
  });

  it('answers 404 for an unknown id', () => {
    expect(restockItem(pantryOf(), 'salt', { amount: 1, unit: 'kg' }).status).toBe(404);
  });

  it('rethrows a failure it does not recognize', () => {
    expect(() => restockItem(new FailingPantry(), 'flour', { amount: 1, unit: 'kg' })).toThrow(
      'storage failed',
    );
  });
});

describe('listLowStock', () => {
  it('lists only the items that need reordering', () => {
    expect(listLowStock(pantryOf())).toStrictEqual({
      body: [RiceBody],
      status: 200,
    });
  });
});
