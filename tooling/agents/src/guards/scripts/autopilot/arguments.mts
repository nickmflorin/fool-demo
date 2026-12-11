// <--- DEMO ONLY ---> autopilot: answers AskUserQuestion during an unattended run
import type { ArgumentsError } from '@larder/node-lib/cli';
import { Command, InvalidArgumentError } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import { positiveIntegerOf } from '@tooling/lib/integers';

import type { AutopilotArguments } from './types.mts';

import { AutopilotAction } from './constants.mts';

const actionOf = (value: string): AutopilotAction => {
  const actions = Object.values(AutopilotAction);
  const action = actions.find(member => member === value);
  if (action === undefined) {
    throw new InvalidArgumentError(`expected one of ${actions.join(', ')}`);
  }
  return action;
};

const collectedPullRequests = (value: string, previous?: readonly number[]): number[] => {
  const number = positiveIntegerOf(value);
  if (number === null) {
    throw new InvalidArgumentError('expected a pull request number');
  }
  return [...(previous ?? []), number];
};

const AutopilotCommand = Command.named('autopilot')
  .argument('<action>', 'start, show or stop', actionOf)
  .requiredOption('--session <id>', 'the session autopilot is started, shown or stopped for')
  .option(
    '--takeover <pull request>',
    'a pull request of another author the kickoff named a takeover of, repeatable',
    collectedPullRequests,
  );

/**
 * Parses the command line of the autopilot command.
 */
export const parseAutopilotArguments = (
  argv: readonly string[],
): Result<AutopilotArguments, ArgumentsError> => {
  const { data, error } = AutopilotCommand.parseArguments(argv);
  return error === undefined
    ? {
        data: {
          action: data.positionals[0],
          sessionId: data.options.session,
          takeovers: data.options.takeover ?? [],
        },
      }
    : { error };
};
