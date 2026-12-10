import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import {
  DefaultPantryFile,
  isUnit,
  loadPantry,
  pantryPathOf,
  savePantry,
  StoreFormatError,
} from '../src/store.mts';

import { FlourItem, makeTempDir, removeTempDirs, RiceItem, seedPantryFile } from './fixtures.mts';

const ValidItem = {
  caseSize: 4,
  id: 'flour',
  name: 'Flour',
  stock: { amount: 2, unit: 'kg' },
  threshold: { amount: 1, unit: 'kg' },
  unitPrice: { currency: 'USD', minor: 250 },
};

describe('loadPantry and savePantry', () => {
  afterEach(removeTempDirs);

  it('round trips every item, with and without an expiry date', () => {
    const path = join(makeTempDir(), 'larder.json');
    seedPantryFile(path);
    expect(loadPantry(path).list()).toStrictEqual([FlourItem, RiceItem]);
  });

  it('saves a loaded pantry back to the same items', () => {
    const path = join(makeTempDir(), 'larder.json');
    seedPantryFile(path);
    savePantry(path, loadPantry(path));
    expect(loadPantry(path).list()).toStrictEqual([FlourItem, RiceItem]);
  });

  it.each<[string, unknown]>([
    ['the file is not an array', {}],
    ['an item is a number', [1]],
    ['an item is null', [null]],
    ['an item is an array', [[]]],
    ['an id is not a string', [{ ...ValidItem, id: 5 }]],
    ['a case size is not a number', [{ ...ValidItem, caseSize: '4' }]],
    ['an expiry date is not a string', [{ ...ValidItem, expiresOn: 20270131 }]],
    ['a stock is not an object', [{ ...ValidItem, stock: 'lots' }]],
    ['a unit is unknown', [{ ...ValidItem, stock: { amount: 2, unit: 'oz' } }]],
    ['an amount is not a number', [{ ...ValidItem, stock: { amount: '2', unit: 'kg' } }]],
    ['a currency is unknown', [{ ...ValidItem, unitPrice: { currency: 'JPY', minor: 250 } }]],
    ['a price is not a number', [{ ...ValidItem, unitPrice: { currency: 'USD', minor: '250' } }]],
  ])('rejects a file where %s', (_label, contents) => {
    const path = join(makeTempDir(), 'larder.json');
    writeFileSync(path, JSON.stringify(contents));
    expect(() => loadPantry(path)).toThrow(StoreFormatError);
  });
});

describe('pantryPathOf', () => {
  it.each<[string, string | undefined, string]>([
    ['defaults to larder.json in the working directory', undefined, join('/work', 'larder.json')],
    ['resolves a given file against the working directory', 'pantry.json', '/work/pantry.json'],
    ['keeps an absolute file as given', '/data/pantry.json', '/data/pantry.json'],
  ])('%s', (_label, file, expected) => {
    expect(pantryPathOf(file, '/work')).toStrictEqual(expected);
  });

  it('names the default file as ./larder.json', () => {
    expect(DefaultPantryFile).toBe('./larder.json');
  });
});

describe('isUnit', () => {
  it.each<[string, unknown, boolean]>([
    ['accepts a known unit', 'kg', true],
    ['rejects an unknown unit', 'oz', false],
    ['rejects a non-string', 5, false],
  ])('%s', (_label, value, expected) => {
    expect(isUnit(value)).toStrictEqual(expected);
  });
});
