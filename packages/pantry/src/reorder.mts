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
  const nearest = Math.round(casesNeeded);
  const isWhole = Math.abs(casesNeeded - nearest) <= CaseRoundingTolerance * Math.max(1, nearest);
  return (isWhole ? nearest : Math.ceil(casesNeeded)) * item.caseSize;
};
