import type { Currency, Money } from './money.mts';

import { format } from './money.mts';

const MinorUnitsPerMajor = 100;

const MinorUnitSymbols = {
  EUR: 'c',
  GBP: 'p',
  USD: '¢',
} as const satisfies Record<Currency, string>;

export const formatMinor = (value: Money): string => {
  if (Math.abs(value.minor) >= MinorUnitsPerMajor) {
    return format(value);
  }
  const sign = value.minor < 0 ? '-' : '';
  return `${sign}${Math.abs(value.minor)}${MinorUnitSymbols[value.currency]}`;
};
