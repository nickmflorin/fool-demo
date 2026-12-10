import type { Unit } from './quantity.mts';

export interface UnitMismatchErrorFields {
  readonly from: Unit;
  readonly to: Unit;
}

export class UnitMismatchError extends Error {
  readonly from: Unit;
  readonly to: Unit;

  constructor({ from, to }: UnitMismatchErrorFields, options?: ErrorOptions) {
    super(`Cannot convert ${from} to ${to}`, options);
    this.name = 'UnitMismatchError';
    this.from = from;
    this.to = to;
  }
}
