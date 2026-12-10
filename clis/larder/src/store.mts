import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { Currency, Money, Quantity, Unit } from '@larder/units';
import { money, quantity } from '@larder/units';
import type { PantryItem } from '@larder/pantry';
import { Pantry, pantryItem } from '@larder/pantry';

type Fields = Partial<Record<string, unknown>>;

export const DefaultPantryFile = './larder.json';

const Units = ['count', 'g', 'kg', 'l', 'ml'] as const satisfies readonly Unit[];

const Currencies = ['EUR', 'GBP', 'USD'] as const satisfies readonly Currency[];

export class StoreFormatError extends Error {
  public constructor(reason: string) {
    super(`The pantry file is malformed: ${reason}`);
    this.name = 'StoreFormatError';
  }
}

export const isUnit = (value: unknown): value is Unit => Units.some(unit => unit === value);

const isCurrency = (value: unknown): value is Currency =>
  Currencies.some(currency => currency === value);

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const fieldsOf = (value: unknown, label: string): Fields => {
  if (!isFields(value)) {
    throw new StoreFormatError(`${label} must be an object`);
  }
  return value;
};

const stringOf = (value: unknown, label: string): string => {
  if (typeof value !== 'string') {
    throw new StoreFormatError(`${label} must be a string`);
  }
  return value;
};

const numberOf = (value: unknown, label: string): number => {
  if (typeof value !== 'number') {
    throw new StoreFormatError(`${label} must be a number`);
  }
  return value;
};

const parseQuantity = (value: unknown, label: string): Quantity => {
  const { amount, unit } = fieldsOf(value, label);
  if (!isUnit(unit)) {
    throw new StoreFormatError(`${label}.unit is not a known unit`);
  }
  return quantity(numberOf(amount, `${label}.amount`), unit);
};

const parseMoney = (value: unknown, label: string): Money => {
  const { currency, minor } = fieldsOf(value, label);
  if (!isCurrency(currency)) {
    throw new StoreFormatError(`${label}.currency is not a known currency`);
  }
  return money(numberOf(minor, `${label}.minor`), currency);
};

const parseItem = (value: unknown, index: number): PantryItem => {
  const label = `item ${String(index)}`;
  const { caseSize, expiresOn, id, name, stock, threshold, unitPrice } = fieldsOf(value, label);
  return pantryItem({
    caseSize: numberOf(caseSize, `${label}.caseSize`),
    ...(expiresOn === undefined ? {} : { expiresOn: stringOf(expiresOn, `${label}.expiresOn`) }),
    id: stringOf(id, `${label}.id`),
    name: stringOf(name, `${label}.name`),
    stock: parseQuantity(stock, `${label}.stock`),
    threshold: parseQuantity(threshold, `${label}.threshold`),
    unitPrice: parseMoney(unitPrice, `${label}.unitPrice`),
  });
};

export const pantryPathOf = (file: string | undefined, cwd: string): string =>
  resolve(cwd, file ?? DefaultPantryFile);

export const loadPantry = (path: string): Pantry => {
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (!Array.isArray(parsed)) {
    throw new StoreFormatError('the file must hold an array of items');
  }
  return new Pantry(parsed.map((entry: unknown, index) => parseItem(entry, index)));
};

export const savePantry = (path: string, pantry: Pantry): void => {
  writeFileSync(path, `${JSON.stringify(pantry.list(), null, 2)}\n`);
};
