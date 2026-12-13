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

  describe('expiringWithin', () => {
    const onStart: PantryItem = { ...Milk, expiresOn: '2026-03-01' };
    const onLastDay: PantryItem = { ...Flour, expiresOn: '2026-03-08' };
    const afterWindow: PantryItem = { ...Apples, expiresOn: '2026-03-09' };
    const beforeStart: PantryItem = {
      ...Apples,
      expiresOn: '2026-02-28',
      id: 'bread',
      name: 'Bread',
    };

    it('lists the items expiring from the start day through its last day', () => {
      const pantry = new Pantry([onStart, onLastDay, afterWindow, beforeStart]);
      expect(pantry.expiringWithin('2026-03-01', 7)).toStrictEqual([onLastDay, onStart]);
    });

    it('leaves out an undated item without raising an error', () => {
      const pantry = new Pantry([Flour, onStart]);
      expect(pantry.expiringWithin('2026-03-01', 7)).toStrictEqual([onStart]);
    });

    it('returns the items in name order', () => {
      const pantry = new Pantry([onStart, onLastDay]);
      expect(pantry.expiringWithin('2026-03-01', 7).map(item => item.name)).toStrictEqual([
        'Flour',
        'Milk',
      ]);
    });

    it('is empty when nothing expires in the window', () => {
      expect(new Pantry([afterWindow, Flour]).expiringWithin('2026-03-01', 7)).toStrictEqual([]);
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
