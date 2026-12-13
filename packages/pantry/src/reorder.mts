import { compare, convert } from '@larder/units';

import type { PantryItem } from './item.mts';

const CaseRoundingTolerance = 1e-9;

export const needsReorder = (item: PantryItem): boolean => compare(item.stock, item.threshold) <= 0;

export const reorderQuantityOf = (item: PantryItem): number => {
  if (!needsReorder(item)) {
    return 0;
  }
  const casesNeeded =
    (2 * convert(item.threshold, item.stock.unit).amount - item.stock.amount) / item.caseSize;
  return Math.ceil(casesNeeded * (1 - CaseRoundingTolerance)) * item.caseSize;
};
