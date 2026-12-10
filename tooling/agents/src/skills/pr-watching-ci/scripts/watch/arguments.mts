import { ArgumentsError, ArgumentsErrorKind, Command } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import {
  CheckWaitBudgetMinutes,
  WatchBudgetMinutes,
  WatchPollSeconds,
} from '@tooling/monorepo/config/pull-requests/landing';
import { WatchEndCondition } from '@tooling/monorepo/model';

import type { WatchArguments } from './types.mts';

const PositiveIntegerPattern = /^[1-9]\d*$/;

const WatchCommand = Command.named('watch')
  .argument('<pull-requests...>', 'the numbers of the pull requests to watch')
  .option('--interval <seconds>', 'the seconds between two reads of each pull request')
  .option('--budget-minutes <minutes>', 'the minutes after which the watch ends')
  .option('--first-event', 'ends the watch at the first read that printed an event')
  .option('--until-closed', 'ends the watch only when every pull request has closed')
  .option(
    '--until-checks-concluded',
    'ends the watch only when no check of any pull request is still running',
  );

const invalid = (detail: string): { readonly error: ArgumentsError } => ({
  error: new ArgumentsError({ detail, kind: ArgumentsErrorKind.Invalid }),
});

const watchEndOf = ({
  untilChecksConcluded,
  untilClosed,
}: {
  readonly untilChecksConcluded: boolean;
  readonly untilClosed: boolean;
}): Result<
  { readonly defaultBudgetMinutes: number; readonly until: WatchEndCondition },
  ArgumentsError
> => {
  if (!untilChecksConcluded) {
    return {
      data: {
        defaultBudgetMinutes: WatchBudgetMinutes,
        until: untilClosed ? WatchEndCondition.Closed : WatchEndCondition.Settled,
      },
    };
  }
  if (untilClosed) {
    return invalid('--until-checks-concluded and --until-closed cannot be combined');
  }
  return {
    data: {
      defaultBudgetMinutes: CheckWaitBudgetMinutes,
      until: WatchEndCondition.ChecksConcluded,
    },
  };
};

export const parseWatchArguments = (
  argv: readonly string[],
): Result<WatchArguments, ArgumentsError> => {
  const { data, error } = WatchCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  const badNumber = [
    ...data.positionals[0],
    data.options.interval ?? '1',
    data.options.budgetMinutes ?? '1',
  ].find(value => !PositiveIntegerPattern.test(value));
  if (badNumber !== undefined) {
    return invalid(`expected a positive whole number, received '${badNumber}'`);
  }
  const end = watchEndOf({
    untilChecksConcluded: data.options.untilChecksConcluded === true,
    untilClosed: data.options.untilClosed === true,
  });
  if (end.error !== undefined) {
    return { error: end.error };
  }
  return {
    data: {
      budgetMinutes:
        data.options.budgetMinutes === undefined
          ? end.data.defaultBudgetMinutes
          : Number(data.options.budgetMinutes),
      firstEvent: data.options.firstEvent === true,
      intervalSeconds:
        data.options.interval === undefined ? WatchPollSeconds : Number(data.options.interval),
      pullRequests: [...new Set(data.positionals[0].map(Number))],
      until: end.data.until,
    },
  };
};
