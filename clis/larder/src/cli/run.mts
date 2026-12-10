import type { ArgumentsError } from '@larder/node-lib/cli';
import { exitStatusOf } from '@larder/node-lib/cli';

import type { CommandContext } from '../context.mts';

import { listAction, ListCommand } from '../commands/list.mts';
import { restockAction, RestockCommand } from '../commands/restock.mts';

const Usage = 'Usage: larder <list|restock> [options]';

const reportArgumentsError = (error: ArgumentsError, { output }: CommandContext): number =>
  exitStatusOf(error, {
    error: text => {
      output.error(text);
    },
    out: text => {
      output.log(text);
    },
  });

const runList = (argv: readonly string[], context: CommandContext): number => {
  const { data, error } = ListCommand.parseArguments(argv);
  if (error !== undefined) {
    return reportArgumentsError(error, context);
  }
  listAction(data, context);
  return 0;
};

const runRestock = (argv: readonly string[], context: CommandContext): number => {
  const { data, error } = RestockCommand.parseArguments(argv);
  if (error !== undefined) {
    return reportArgumentsError(error, context);
  }
  restockAction(data, context);
  return 0;
};

const dispatch = (argv: readonly string[], context: CommandContext): number => {
  const rest = argv.slice(1);
  switch (argv.at(0)) {
    case 'list':
      return runList(rest, context);
    case 'restock':
      return runRestock(rest, context);
    default:
      context.output.error(Usage);
      return 2;
  }
};

export const runCli = (argv: readonly string[], context: CommandContext): number => {
  try {
    return dispatch(argv, context);
  } catch (error: unknown) {
    context.output.error(String(error));
    return 1;
  }
};
