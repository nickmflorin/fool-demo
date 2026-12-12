import { describe, expect, it } from 'vitest';
import { money, quantity } from '@larder/units';

import type { PantryItem } from '../src/item.mts';

import { InvalidItemError, ItemNotFoundError } from '../src/errors.mts';
import { Pantry } from '../src/pantry.mts';

const Flour: PantryItem = {
  caseSize: 12,
  id: 'flour',
  name: 'Flour',
  stock: quantity(2, 'kg'),
  threshold: quantity(1, 'kg'),
  unitPrice: money(250, 'USD'),
};

const Apples: PantryItem = {
  ...Flour,
  id: 'apples',
  name: 'Apples',
  stock: quantity(1, 'count'),
  threshold: quantity(6, 'count'),
};

const Milk: PantryItem = {
  ...Flour,
  id: 'milk',
  name: 'Milk',
  stock: quantity(3, 'l'),
  threshold: quantity(2, 'l'),
};

const Today = '2026-12-10';

describe('Pantry', () => {
  it('starts empty', () => {
    expect(new Pantry().list()).toStrictEqual([]);
  });

  it('holds the items it is constructed with', () => {
    expect(new Pantry([Flour, Milk]).list()).toStrictEqual([Flour, Milk]);
  });

  it('rejects a duplicate id in its constructor', () => {
    expect(() => new Pantry([Flour, Flour])).toThrow(InvalidItemError);
  });

  describe('add', () => {
    it('makes an item retrievable', () => {
      const pantry = new Pantry();
      pantry.add(Flour);
      expect(pantry.get('flour')).toStrictEqual(Flour);
    });

    it('rejects a duplicate id', () => {
      const pantry = new Pantry([Flour]);
      expect(() => {
        pantry.add({ ...Milk, id: 'flour' });
      }).toThrow(InvalidItemError);
    });
  });

  describe('expiringWithin', () => {
    it('lists the items expiring inside the window, sorted by name', () => {
      const pantry = new Pantry([
        { ...Milk, expiresOn: '2026-12-12' },
        { ...Flour, expiresOn: '2026-12-10' },
        { ...Apples, expiresOn: '2026-12-11' },
      ]);
      expect(pantry.expiringWithin(Today, 7).map(item => item.id)).toStrictEqual([
        'apples',
        'flour',
        'milk',
      ]);
    });

    it('leaves out an item with no date, an expired item and one past the window', () => {
      const pantry = new Pantry([
        Flour,
        { ...Milk, expiresOn: '2026-12-09' },
        { ...Apples, expiresOn: '2026-12-30' },
      ]);
      expect(pantry.expiringWithin(Today, 7)).toStrictEqual([]);
    });
  });

  describe('get', () => {
    it('returns the item with the id', () => {
      expect(new Pantry([Flour, Milk]).get('milk')).toStrictEqual(Milk);
    });

    it('throws for an unknown id', () => {
      const pantry = new Pantry([Flour]);
      expect(() => pantry.get('sugar')).toThrow(ItemNotFoundError);
    });

    it('names the unknown id on the error', () => {
      const pantry = new Pantry([Flour]);
      expect(() => pantry.get('sugar')).toThrow('sugar');
    });
  });

  describe('list', () => {
    it('sorts the items by name', () => {
      expect(new Pantry([Milk, Flour, Apples]).list()).toStrictEqual([Apples, Flour, Milk]);
    });

    it('returns a copy the pantry does not share', () => {
      const pantry = new Pantry([Flour]);
      pantry.list();
      pantry.add(Milk);
      expect(pantry.list()).toStrictEqual([Flour, Milk]);
    });
  });

  describe('lowStock', () => {
    it('lists only the items below their threshold', () => {
      expect(new Pantry([Milk, Flour, Apples]).lowStock()).toStrictEqual([Apples]);
    });

    it('is empty when every item is above its threshold', () => {
      expect(new Pantry([Flour, Milk]).lowStock()).toStrictEqual([]);
    });
  });

  describe('replace', () => {
    it('swaps in the new item under the same id', () => {
      const pantry = new Pantry([Flour]);
      const restocked = { ...Flour, stock: quantity(9, 'kg') };
      pantry.replace(restocked);
      expect(pantry.get('flour')).toStrictEqual(restocked);
    });

    it('throws for an unknown id', () => {
      const pantry = new Pantry([Flour]);
      expect(() => {
        pantry.replace(Milk);
      }).toThrow(ItemNotFoundError);
    });
  });
});
