import { format, formatQuantity } from '@larder/units';
import type { PantryItem } from '@larder/pantry';
import { needsReorder } from '@larder/pantry';

export interface SerializedItem {
  readonly caseSize: number;
  readonly expiresOn: string | undefined;
  readonly id: string;
  readonly name: string;
  readonly needsReorder: boolean;
  readonly stock: string;
  readonly threshold: string;
  readonly unitPrice: string;
}

export const serializeItem = (item: PantryItem): SerializedItem => ({
  caseSize: item.caseSize,
  expiresOn: item.expiresOn,
  id: item.id,
  name: item.name,
  needsReorder: needsReorder(item),
  stock: formatQuantity(item.stock),
  threshold: formatQuantity(item.threshold),
  unitPrice: format(item.unitPrice).text,
});
