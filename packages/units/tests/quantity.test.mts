import { describe, expect, it } from 'vitest';

import type { Dimension, Unit } from '../src/quantity.mts';

import { UnitMismatchError } from '../src/errors.mts';
import {
  add,
  compare,
  convert,
  dimensionOf,
  formatQuantity,
  quantity,
  subtract,
} from '../src/quantity.mts';

describe('dimensionOf', () => {
  it.each<[Unit, Dimension]>([
    ['count', 'count'],
    ['g', 'mass'],
    ['kg', 'mass'],
    ['l', 'volume'],
    ['ml', 'volume'],
  ])('places %s in the %s dimension', (unit, dimension) => {
    expect(dimensionOf(unit)).toBe(dimension);
  });
});

describe('quantity', () => {
  it('builds a quantity from an amount and a unit', () => {
    expect(quantity(2.5, 'kg')).toStrictEqual({ amount: 2.5, unit: 'kg' });
  });

  it('accepts zero', () => {
    expect(quantity(0, 'count')).toStrictEqual({ amount: 0, unit: 'count' });
  });

  it.each<[string, number]>([
    ['a negative amount', -1],
    ['NaN', Number.NaN],
    ['infinity', Number.POSITIVE_INFINITY],
  ])('throws a RangeError for %s', (_label, amount) => {
    expect(() => quantity(amount, 'g')).toThrow(RangeError);
  });
});

describe('convert', () => {
  it.each<[string, number, Unit, Unit, number]>([
    ['kilograms to grams', 1.5, 'kg', 'g', 1500],
    ['grams to kilograms', 500, 'g', 'kg', 0.5],
    ['liters to milliliters', 2, 'l', 'ml', 2000],
    ['milliliters to liters', 250, 'ml', 'l', 0.25],
    ['a fractional amount without floating-point error', 1.001, 'kg', 'g', 1001],
    ['a unit to itself', 3, 'count', 'count', 3],
  ])('converts %s', (_label, amount, from, to, expected) => {
    expect(convert(quantity(amount, from), to)).toStrictEqual({ amount: expected, unit: to });
  });

  it('throws a UnitMismatchError across dimensions', () => {
    expect(() => convert(quantity(1, 'kg'), 'l')).toThrow(UnitMismatchError);
  });

  it('names both units on the mismatch', () => {
    expect(() => convert(quantity(1, 'kg'), 'l')).toThrow(
      expect.objectContaining({ from: 'kg', to: 'l' }),
    );
  });
});

describe('add', () => {
  it('adds quantities of one unit', () => {
    expect(add(quantity(2, 'kg'), quantity(3, 'kg'))).toStrictEqual({ amount: 5, unit: 'kg' });
  });

  it("returns the sum in the left operand's unit", () => {
    expect(add(quantity(1, 'kg'), quantity(500, 'g'))).toStrictEqual({ amount: 1.5, unit: 'kg' });
  });

  it('throws a UnitMismatchError across dimensions', () => {
    expect(() => add(quantity(1, 'kg'), quantity(1, 'l'))).toThrow(UnitMismatchError);
  });
});

describe('subtract', () => {
  it("returns the difference in the left operand's unit", () => {
    expect(subtract(quantity(2, 'kg'), quantity(500, 'g'))).toStrictEqual({
      amount: 1.5,
      unit: 'kg',
    });
  });

  it('clamps at zero rather than going negative', () => {
    expect(subtract(quantity(1, 'kg'), quantity(2000, 'g'))).toStrictEqual({
      amount: 0,
      unit: 'kg',
    });
  });

  it('throws a UnitMismatchError across dimensions', () => {
    expect(() => subtract(quantity(1, 'count'), quantity(1, 'g'))).toThrow(UnitMismatchError);
  });
});

describe('compare', () => {
  it.each<[string, number, Unit, number, Unit, -1 | 0 | 1]>([
    ['a smaller left', 1, 'kg', 2000, 'g', -1],
    ['a larger left', 2, 'l', 500, 'ml', 1],
    ['equal quantities in different units', 1, 'kg', 1000, 'g', 0],
    ['equal fractional quantities in different units', 1001, 'g', 1.001, 'kg', 0],
    ['equal quantities in one unit', 4, 'count', 4, 'count', 0],
  ])('orders %s', (_label, leftAmount, leftUnit, rightAmount, rightUnit, expected) => {
    expect(compare(quantity(leftAmount, leftUnit), quantity(rightAmount, rightUnit))).toBe(
      expected,
    );
  });

  it('throws a UnitMismatchError across dimensions', () => {
    expect(() => compare(quantity(1, 'kg'), quantity(1, 'ml'))).toThrow(UnitMismatchError);
  });
});

describe('formatQuantity', () => {
  it.each<[number, Unit, string]>([
    [1.5, 'kg', '1.5 kg'],
    [3, 'count', '3 count'],
    [250, 'ml', '250 ml'],
  ])('formats %s %s as %s', (amount, unit, expected) => {
    expect(formatQuantity(quantity(amount, unit))).toBe(expected);
  });
});
