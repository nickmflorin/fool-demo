import type { ParsedArgumentsOf } from '@larder/node-lib/cli';
import { Command } from '@larder/node-lib/cli';
import { formatQuantity, quantity } from '@larder/units';
import { restock } from '@larder/pantry';

import type { CommandContext } from '../context.mts';

import { isUnit, loadPantry, pantryPathOf, savePantry } from '../store.mts';

export const RestockCommand = Command.named('restock')
  .argument('<id>', 'the id of the item to restock')
  .argument('<amount>', 'the amount to add')
  .argument('<unit>', 'the unit of the amount: count, g, kg, l or ml')
  .option('--file <path>', 'the pantry file to update');

export const restockAction = (
  { options, positionals }: ParsedArgumentsOf<typeof RestockCommand>,
  { cwd, output }: CommandContext,
): void => {
  const [id, amount, unit] = positionals;
  if (!isUnit(unit)) {
    throw new RangeError(`Unknown unit: ${unit}`);
  }
  const path = pantryPathOf(options.file, cwd);
  const pantry = loadPantry(path);
  const restocked = restock(pantry.get(id), quantity(Number(amount), unit));
  pantry.replace(restocked);
  savePantry(path, pantry);
  output.log(`${restocked.name}: ${formatQuantity(restocked.stock)}`);
};
