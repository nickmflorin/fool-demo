import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';
import { ItemNotFoundError } from '@larder/pantry';

import { restockAction } from '../../src/commands/restock.mts';
import { loadPantry } from '../../src/store.mts';
import { makeTempDir, recorderOf, removeTempDirs, seedPantryFile } from '../fixtures.mts';

describe('restockAction', () => {
  afterEach(removeTempDirs);

  it('adds the amount to the item, saves the file and reports the new stock', () => {
    const cwd = makeTempDir();
    const path = join(cwd, 'pantry.json');
    seedPantryFile(path);
    const { logged, output } = recorderOf();
    restockAction(
      { options: { file: 'pantry.json' }, positionals: ['flour', '3', 'kg'] },
      { cwd, output },
    );
    expect(logged).toStrictEqual(['Flour: 5 kg']);
    expect(loadPantry(path).get('flour').stock).toStrictEqual({ amount: 5, unit: 'kg' });
  });

  it('adds an amount given in another unit of the same dimension', () => {
    const cwd = makeTempDir();
    seedPantryFile(join(cwd, 'larder.json'));
    const { logged, output } = recorderOf();
    restockAction({ options: {}, positionals: ['rice', '500', 'g'] }, { cwd, output });
    expect(logged).toStrictEqual(['Rice: 1000 g']);
  });

  it.each<[string, readonly [string, string, string], new (...args: never[]) => Error]>([
    ['an unknown unit', ['flour', '3', 'oz'], RangeError],
    ['an amount that is not a number', ['flour', 'lots', 'kg'], RangeError],
    ['an id the pantry does not hold', ['sugar', '1', 'kg'], ItemNotFoundError],
  ])('refuses %s', (_label, positionals, error) => {
    const cwd = makeTempDir();
    seedPantryFile(join(cwd, 'larder.json'));
    const { output } = recorderOf();
    expect(() => {
      restockAction({ options: {}, positionals: [...positionals] }, { cwd, output });
    }).toThrow(error);
  });
});
