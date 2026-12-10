import type { Money, Quantity } from '@larder/units';
import { dimensionOf } from '@larder/units';

import { InvalidItemError } from './errors.mts';

export interface PantryItem {
  readonly caseSize: number;
  readonly expiresOn?: string;
  readonly id: string;
  readonly name: string;
  readonly stock: Quantity;
  readonly threshold: Quantity;
  readonly unitPrice: Money;
}

export const pantryItem = (fields: PantryItem): PantryItem => {
  if (fields.id.trim() === '') {
    throw new InvalidItemError('the id is empty');
  }
  if (fields.name.trim() === '') {
    throw new InvalidItemError('the name is empty');
  }
  if (!Number.isInteger(fields.caseSize) || fields.caseSize <= 0) {
    throw new InvalidItemError('the case size is not a positive integer');
  }
  if (dimensionOf(fields.stock.unit) !== dimensionOf(fields.threshold.unit)) {
    throw new InvalidItemError('the stock and the threshold differ in dimension');
  }
  return fields;
};
