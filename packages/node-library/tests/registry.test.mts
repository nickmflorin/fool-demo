import { describe, expect, it } from 'vitest';

import type { RegistryId } from '../src/registry.mts';

import { defineRegistry } from '../src/registry.mts';

const FruitIds = Object.freeze({ Apple: 'apple', Pear: 'pear' } as const);

const Fruits = defineRegistry(FruitIds, [
  { color: 'red', id: FruitIds.Apple },
  { color: 'green', id: FruitIds.Pear },
]);

type FruitId = RegistryId<typeof Fruits>;

describe('defineRegistry', () => {
  it('keeps every entry in the order it was declared', () => {
    expect(Fruits.all).toStrictEqual([
      { color: 'red', id: 'apple' },
      { color: 'green', id: 'pear' },
    ]);
  });

  it('returns the entry an identifier selects, at its declared literal type', () => {
    const color: 'green' = Fruits.get(FruitIds.Pear).color;
    expect(color).toBe('green');
  });

  it.each<[string, unknown, boolean]>([
    ['a declared identifier', 'apple', true],
    ['an undeclared string', 'plum', false],
    ['a value that is not a string', 7, false],
  ])('narrows %s to an identifier only where it is one', (_label, value, expected) => {
    expect(Fruits.isId(value)).toBe(expected);
  });

  it('derives the identifier union from the entries', () => {
    const identifiers: readonly FruitId[] = Fruits.all.map(entry => entry.id);
    expect(identifiers).toStrictEqual(['apple', 'pear']);
  });

  it('refuses two entries that share an identifier, naming it', () => {
    expect(() =>
      defineRegistry(FruitIds, [
        { id: FruitIds.Apple },
        { id: FruitIds.Pear },
        { id: FruitIds.Apple },
      ]),
    ).toThrow('these repeat: apple.');
  });
});
