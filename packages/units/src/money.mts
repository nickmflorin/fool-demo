export type Currency = 'EUR' | 'GBP' | 'USD';

export interface Money {
  readonly currency: Currency;
  readonly minor: number;
}

export interface PricedLine {
  readonly amount: number;
  readonly unitPrice: Money;
}

const CurrencySymbols = {
  EUR: '€',
  GBP: '£',
  USD: '$',
} as const satisfies Record<Currency, string>;

export const money = (minor: number, currency: Currency): Money => {
  if (!Number.isInteger(minor)) {
    throw new RangeError(`Money needs an integer number of minor units, received ${minor}`);
  }
  return { currency, minor };
};

export const format = (value: Money): string => {
  const sign = value.minor < 0 ? '-' : '';
  return `${sign}${CurrencySymbols[value.currency]}${(Math.abs(value.minor) / 100).toFixed(2)}`;
};

export const lineTotal = (line: PricedLine): Money =>
  money(Math.floor(line.amount * line.unitPrice.minor + 0.5), line.unitPrice.currency);

export const totalOf = (lines: readonly PricedLine[], currency: Currency): Money =>
  money(
    lines.reduce((sum, line) => sum + lineTotal(line).minor, 0),
    currency,
  );
