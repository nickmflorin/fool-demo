import { describe, expect, it } from 'vitest';

import type { Currency } from '../src/money.mts';

import { formatMinor } from '../src/minor-units.mts';
import { format, money } from '../src/money.mts';

describe('formatMinor', () => {
  it.each<[number, Currency, string]>([
    [45, 'USD', '45¢'],
    [99, 'GBP', '99p'],
    [45, 'EUR', '45c'],
    [1, 'USD', '1¢'],
  ])('formats %s %s in minor units as %s', (minor, currency, expected) => {
    expect(formatMinor(money(minor, currency))).toBe(expected);
  });

  it.each<[Currency, string]>([
    ['USD', '0¢'],
    ['GBP', '0p'],
    ['EUR', '0c'],
  ])('formats zero %s as %s', (currency, expected) => {
    expect(formatMinor(money(0, currency))).toBe(expected);
  });

  it.each<[number, Currency, string]>([
    [-45, 'USD', '-45¢'],
    [-99, 'GBP', '-99p'],
    [-5, 'EUR', '-5c'],
  ])('keeps the sign of %s %s as %s', (minor, currency, expected) => {
    expect(formatMinor(money(minor, currency))).toBe(expected);
  });

  it.each<[number, Currency, string]>([
    [100, 'USD', '$1.00'],
    [-100, 'GBP', '-£1.00'],
    [100, 'EUR', '€1.00'],
  ])('formats exactly one major unit, %s %s, as %s', (minor, currency, expected) => {
    expect(formatMinor(money(minor, currency))).toBe(expected);
  });

  it.each<[number, Currency]>([
    [1250, 'USD'],
    [-250, 'GBP'],
    [300, 'EUR'],
  ])('formats %s %s as format does', (minor, currency) => {
    expect(formatMinor(money(minor, currency))).toBe(format(money(minor, currency)));
  });
});
