import { describe, expect, it } from 'vitest';

import type { Currency } from '../src/money.mts';

import { format, lineTotal, money, totalOf } from '../src/money.mts';

describe('money', () => {
  it('builds money from minor units and a currency', () => {
    expect(money(1250, 'USD')).toStrictEqual({ currency: 'USD', minor: 1250 });
  });

  it('accepts a negative integer', () => {
    expect(money(-300, 'EUR')).toStrictEqual({ currency: 'EUR', minor: -300 });
  });

  it.each<[string, number]>([
    ['a fraction', 12.5],
    ['NaN', Number.NaN],
    ['infinity', Number.POSITIVE_INFINITY],
  ])('throws a RangeError for %s', (_label, minor) => {
    expect(() => money(minor, 'GBP')).toThrow(RangeError);
  });
});

describe('format', () => {
  it.each<[number, Currency, string]>([
    [1250, 'USD', '$12.50'],
    [300, 'EUR', '€3.00'],
    [99, 'GBP', '£0.99'],
    [0, 'USD', '$0.00'],
    [-250, 'USD', '-$2.50'],
  ])('formats %s %s as %s', (minor, currency, expected) => {
    expect(format(money(minor, currency)).text).toBe(expected);
  });

  it.each<[number, Currency, string, string]>([
    [1250, 'USD', '$', '12.50'],
    [300, 'EUR', '€', '3.00'],
    [99, 'GBP', '£', '0.99'],
  ])('splits %s %s into the symbol %s and the amount %s', (minor, currency, symbol, amount) => {
    expect(format(money(minor, currency))).toStrictEqual({
      amount,
      symbol,
      text: `${symbol}${amount}`,
    });
  });

  it('keeps the sign out of the amount and in the text', () => {
    expect(format(money(-250, 'USD'))).toStrictEqual({
      amount: '2.50',
      symbol: '$',
      text: '-$2.50',
    });
  });
});

describe('lineTotal', () => {
  it('multiplies a whole amount by the unit price', () => {
    expect(lineTotal({ amount: 3, unitPrice: money(250, 'USD') })).toStrictEqual({
      currency: 'USD',
      minor: 750,
    });
  });

  it('keeps the currency of the unit price', () => {
    expect(lineTotal({ amount: 2, unitPrice: money(100, 'GBP') }).currency).toBe('GBP');
  });

  it.each<[string, number, number, number]>([
    ['up on exactly half', 0.5, 25, 13],
    ['up on a half after a whole', 1.5, 3, 5],
    ['down below half', 0.4, 11, 4],
    ['to zero for a zero amount', 0, 250, 0],
  ])('rounds %s', (_label, amount, minor, expected) => {
    expect(lineTotal({ amount, unitPrice: money(minor, 'EUR') }).minor).toBe(expected);
  });
});

describe('totalOf', () => {
  it('sums the totals of whole-number lines', () => {
    expect(
      totalOf(
        [
          { amount: 2, unitPrice: money(250, 'USD') },
          { amount: 3, unitPrice: money(100, 'USD') },
        ],
        'USD',
      ),
    ).toStrictEqual({ currency: 'USD', minor: 800 });
  });

  it('totals no lines as zero', () => {
    expect(totalOf([], 'EUR')).toStrictEqual({ currency: 'EUR', minor: 0 });
  });

  it('reports the currency it is given', () => {
    expect(totalOf([{ amount: 1, unitPrice: money(99, 'GBP') }], 'GBP').currency).toBe('GBP');
  });
});
