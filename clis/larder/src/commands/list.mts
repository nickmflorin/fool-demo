import type { ParsedArgumentsOf } from '@larder/node-lib/cli';
import { Command } from '@larder/node-lib/cli';
import { format as formatMoney, formatQuantity } from '@larder/units';

import type { CommandContext } from '../context.mts';

import { formatTable } from '../format.mts';
import { loadPantry, pantryPathOf } from '../store.mts';

const ListHeader = ['NAME', 'STOCK', 'THRESHOLD', 'PRICE'] as const;

export const ListCommand = Command.named('list')
  .option('--low', 'list only the items that need reordering')
  .option('--file <path>', 'the pantry file to read');

export const listAction = (
  { options }: ParsedArgumentsOf<typeof ListCommand>,
  { cwd, output }: CommandContext,
): void => {
  const pantry = loadPantry(pantryPathOf(options.file, cwd));
  const items = options.low ? pantry.lowStock() : pantry.list();
  output.log(
    formatTable([
      ListHeader,
      ...items.map(item => [
        item.name,
        formatQuantity(item.stock),
        formatQuantity(item.threshold),
        formatMoney(item.unitPrice).text,
      ]),
    ]),
  );
};
