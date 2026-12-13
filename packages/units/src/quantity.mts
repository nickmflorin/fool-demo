import { UnitMismatchError } from './errors.mts';

export type Unit = 'count' | 'g' | 'kg' | 'l' | 'ml';
export type Dimension = 'count' | 'mass' | 'volume';

export interface Quantity {
  readonly amount: number;
  readonly unit: Unit;
}

const UnitModels = {
  count: { baseFactor: 1, dimension: 'count' },
  g: { baseFactor: 1, dimension: 'mass' },
  kg: { baseFactor: 1000, dimension: 'mass' },
  l: { baseFactor: 1000, dimension: 'volume' },
  ml: { baseFactor: 1, dimension: 'volume' },
} as const satisfies Record<Unit, { readonly baseFactor: number; readonly dimension: Dimension }>;

export const dimensionOf = (unit: Unit): Dimension => UnitModels[unit].dimension;

export const quantity = (amount: number, unit: Unit): Quantity => {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new RangeError(`A quantity needs a finite, non-negative amount, received ${amount}`);
  }
  return { amount, unit };
};

export const convert = (value: Quantity, to: Unit): Quantity => {
  if (dimensionOf(value.unit) !== dimensionOf(to)) {
    throw new UnitMismatchError({ from: value.unit, to });
  }
  return quantity(
    (value.amount * UnitModels[value.unit].baseFactor) / UnitModels[to].baseFactor,
    to,
  );
};

export const add = (left: Quantity, right: Quantity): Quantity =>
  quantity(left.amount + convert(right, left.unit).amount, left.unit);

export const subtract = (left: Quantity, right: Quantity): Quantity =>
  quantity(Math.max(0, left.amount - convert(right, left.unit).amount), left.unit);

const ComparisonTolerance = 1e-9;

export const compare = (left: Quantity, right: Quantity): -1 | 0 | 1 => {
  const converted = convert(right, left.unit);
  const difference = left.amount - converted.amount;
  const scale = Math.max(Math.abs(left.amount), Math.abs(converted.amount));
  if (Math.abs(difference) <= ComparisonTolerance * scale) {
    return 0;
  }
  if (difference < 0) {
    return -1;
  }
  return difference > 0 ? 1 : 0;
};

export const formatQuantity = (value: Quantity): string => `${value.amount} ${value.unit}`;
