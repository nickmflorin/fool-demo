import type { ArgumentsError } from '@larder/node-lib/cli';
import { Command, InvalidArgumentError } from '@larder/node-lib/cli';
import type { Result } from '@larder/node-lib/errors';
import {
  WatchBudgetMinutes,
  WatchPollSeconds,
} from '@tooling/monorepo/config/pull-requests/landing';

import type { BaseCiArguments } from './types.mts';

const positiveNumberOf = (value: string): number => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new InvalidArgumentError('Expected a positive number.');
  }
  return parsed;
};

const BaseCiCommand = Command.named('pr-managing:base-ci')
  .requiredOption('--sha <commit>', 'The commit whose CI run is awaited')
  .option('--interval <seconds>', 'Seconds between reads', positiveNumberOf)
  .option('--budget-minutes <minutes>', 'Minutes to wait before giving up', positiveNumberOf);

export const parseBaseCiArguments = (
  argv: readonly string[],
): Result<BaseCiArguments, ArgumentsError> => {
  const parsed = BaseCiCommand.parseArguments(argv);
  if (parsed.error !== undefined) {
    return { error: parsed.error };
  }
  return {
    data: {
      budgetMinutes: parsed.data.options.budgetMinutes ?? WatchBudgetMinutes,
      intervalSeconds: parsed.data.options.interval ?? WatchPollSeconds,
      sha: parsed.data.options.sha,
    },
  };
};
