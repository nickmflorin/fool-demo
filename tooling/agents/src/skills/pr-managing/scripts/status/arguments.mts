import {
  ArgumentsError,
  ArgumentsErrorKind,
  Command,
  InvalidArgumentError,
} from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import { positiveIntegerOf } from '@tooling/lib/integers';
import { PullRequestStatusEntryInputSchema } from '@tooling/monorepo/model';

import type { StatusArguments } from './types.mts';

import { StatusAction, StatusRecordUsage } from './constants.mts';

const actionOf = (value: string): StatusAction => {
  const actions = Object.values(StatusAction);
  const action = actions.find(member => member === value);
  if (action === undefined) {
    throw new InvalidArgumentError(`expected one of ${actions.join(', ')}`);
  }
  return action;
};

const positiveIntegerArgumentOf = (value: string): number => {
  const integer = positiveIntegerOf(value);
  if (integer === null) {
    throw new InvalidArgumentError('expected a positive integer');
  }
  return integer;
};

const StatusCommand = Command.named('status')
  .argument('<action>', 'record, drop or show', actionOf)
  .requiredOption('--session <id>', 'the orchestrating session whose status file is used')
  .option(
    '--pull-request <number>',
    'the pull request recorded or dropped',
    positiveIntegerArgumentOf,
  )
  .option(
    // <--- DEMO ONLY ---> implement: the issue a status entry closes
    '--issue <number>',
    'the issue the work closes, kept from the last record when omitted',
    positiveIntegerArgumentOf,
  )
  .option('--title <title>', 'the pull request title, kept from the last record when omitted')
  .option('--operation <operation>', 'the operation the pull request is under')
  .option('--step <step>', 'the step of that operation the pull request has reached')
  .option(
    '--queue <position>',
    'the position in the queue, omitted once running',
    positiveIntegerArgumentOf,
  )
  .option('--writer <name>', 'the writer working on the pull request, omitted for none')
  .option('--event <text>', 'the event being recorded');

const invalid = (detail: string): Result<never, ArgumentsError> => ({
  error: new ArgumentsError({ detail, kind: ArgumentsErrorKind.Invalid }),
});

/**
 * Parses the command line of the status command into the arguments its action needs.
 */
export const parseStatusArguments = (
  argv: readonly string[],
): Result<StatusArguments, ArgumentsError> => {
  const { data, error } = StatusCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  const action = data.positionals[0];
  switch (action) {
    case StatusAction.Drop:
      return data.options.pullRequest === undefined
        ? invalid('drop needs --pull-request.')
        : {
            data: { action, number: data.options.pullRequest, sessionId: data.options.session },
          };
    case StatusAction.Record: {
      const input = PullRequestStatusEntryInputSchema.safeParse({
        event: data.options.event,
        status: {
          // <--- DEMO ONLY ---> implement: the issue a status entry closes
          issue: data.options.issue,
          number: data.options.pullRequest,
          operation: data.options.operation,
          queuePosition: data.options.queue ?? null,
          step: data.options.step,
          title: data.options.title,
          writer: data.options.writer ?? null,
        },
      });
      if (input.success) {
        return { data: { action, input: input.data, sessionId: data.options.session } };
      }
      return invalid(
        `${StatusRecordUsage}: ${input.error.issues
          .map(issue => `${issue.path.join('.')} ${issue.message}`)
          .join('; ')}.`,
      );
    }
    case StatusAction.Show:
      return { data: { action, sessionId: data.options.session } };
  }
};
