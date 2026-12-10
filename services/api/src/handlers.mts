import type { Quantity, Unit } from '@larder/units';
import { quantity, UnitMismatchError } from '@larder/units';
import type { Pantry, PantryItem } from '@larder/pantry';
import { consume, ItemNotFoundError, restock } from '@larder/pantry';

import { serializeItem } from './serialize.mts';

export interface HandlerResult {
  readonly body: unknown;
  readonly status: number;
}

interface Adjustment {
  readonly amount: number;
  readonly unit: Unit;
}

const KnownUnits: Readonly<Record<Unit, true>> = {
  count: true,
  g: true,
  kg: true,
  l: true,
  ml: true,
};

const isUnit = (value: unknown): value is Unit =>
  typeof value === 'string' && Object.hasOwn(KnownUnits, value);

const failure = (status: number, message: string): HandlerResult => ({
  body: { error: message },
  status,
});

const adjustmentOf = (body: unknown): Adjustment | null => {
  if (typeof body !== 'object' || body === null) {
    return null;
  }
  const amount = 'amount' in body ? body.amount : null;
  const unit = 'unit' in body ? body.unit : null;
  return typeof amount === 'number' && isUnit(unit) ? { amount, unit } : null;
};

const failureOf = (error: unknown): HandlerResult => {
  if (error instanceof ItemNotFoundError) {
    return failure(404, error.message);
  }
  if (error instanceof RangeError || error instanceof UnitMismatchError) {
    return failure(400, error.message);
  }
  throw error;
};

const adjust = (
  pantry: Pantry,
  id: string,
  body: unknown,
  apply: (item: PantryItem, delta: Quantity) => PantryItem,
): HandlerResult => {
  const adjustment = adjustmentOf(body);
  if (adjustment === null) {
    return failure(400, 'body must be { amount, unit }');
  }
  try {
    const updated = apply(pantry.get(id), quantity(adjustment.amount, adjustment.unit));
    pantry.replace(updated);
    return { body: serializeItem(updated), status: 200 };
  } catch (error) {
    return failureOf(error);
  }
};

export const listItems = (pantry: Pantry): HandlerResult => ({
  body: pantry.list().map(serializeItem),
  status: 200,
});

export const getItem = (pantry: Pantry, id: string): HandlerResult => {
  try {
    return { body: serializeItem(pantry.get(id)), status: 200 };
  } catch (error) {
    return failureOf(error);
  }
};

export const restockItem = (pantry: Pantry, id: string, body: unknown): HandlerResult =>
  adjust(pantry, id, body, restock);

export const consumeItem = (pantry: Pantry, id: string, body: unknown): HandlerResult =>
  adjust(pantry, id, body, consume);

export const listLowStock = (pantry: Pantry): HandlerResult => ({
  body: pantry.lowStock().map(serializeItem),
  status: 200,
});
