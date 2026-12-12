import type { ArgumentsError } from '@larder/node-lib/cli';
import { Command, InvalidArgumentError } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import { positiveIntegerOf } from '@tooling/lib/integers';

import type { RecordArguments } from './types.mts';

import {
  DefaultRunAgentCap,
  DefaultRunProduct,
  DefaultRunScenario,
} from '../config/run-recording.mts';

import { RecordAction } from './constants.mts';

const ScenarioPattern = /^[\w-]+$/;

const actionOf = (value: string): RecordAction => {
  const actions = Object.values(RecordAction);
  const action = actions.find(member => member === value);
  if (action === undefined) {
    throw new InvalidArgumentError(`expected one of ${actions.join(', ')}`);
  }
  return action;
};

const agentCapOf = (value: string): number => {
  const cap = positiveIntegerOf(value);
  if (cap === null) {
    throw new InvalidArgumentError('expected a positive integer');
  }
  return cap;
};

const scenarioOf = (value: string): string => {
  if (!ScenarioPattern.test(value)) {
    throw new InvalidArgumentError('expected letters, digits, underscores and hyphens');
  }
  return value;
};

const RecordCommand = Command.named('record')
  .argument('<action>', 'run, stop or status', actionOf)
  .option('--scenario <name>', 'the name the run is recorded under', scenarioOf)
  .option('--session <id>', 'the session that conducts the run, else the first a hook reports')
  .option('--out <path>', 'the file the events are written to, else one under the store')
  .option('--agent-cap <count>', 'the cap on running agents the run was started with', agentCapOf)
  .option('--teammate <login>', 'the GitHub login of the second developer of the run')
  .option('--product <name>', 'the name of the product the run works on')
  .option('--json', 'status prints one record.status JSON line');

/**
 * Parses the command line of the record command.
 */
export const parseRecordArguments = (
  argv: readonly string[],
): Result<RecordArguments, ArgumentsError> => {
  const { data, error } = RecordCommand.parseArguments(argv);
  return error === undefined
    ? {
        data: {
          action: data.positionals[0],
          agentCap: data.options.agentCap ?? DefaultRunAgentCap,
          json: data.options.json === true,
          out: data.options.out ?? null,
          product: data.options.product ?? DefaultRunProduct,
          scenario: data.options.scenario ?? DefaultRunScenario,
          session: data.options.session ?? null,
          teammate: data.options.teammate ?? '',
        },
      }
    : { error };
};
