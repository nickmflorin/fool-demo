import type { ArgumentsError } from '@larder/node-lib/cli';
import { Command, InvalidArgumentError } from '@larder/node-lib/cli';
import type { Result } from '@larder/node-lib/errors';

export const ScenarioCommands = [
  'issues',
  'mark-base',
  'reset',
  'restart',
  'seed',
  'status',
] as const;

export type ScenarioCommandName = (typeof ScenarioCommands)[number];

export interface ScenarioArguments {
  readonly command: ScenarioCommandName;
  readonly failAt?: string;
  readonly json: boolean;
  readonly stopFile?: string;
  readonly yes: boolean;
}

const isScenarioCommand = (value: string): value is ScenarioCommandName =>
  ScenarioCommands.some(command => command === value);

const commandOf = (value: string): ScenarioCommandName => {
  if (!isScenarioCommand(value)) {
    throw new InvalidArgumentError(`Expected one of: ${ScenarioCommands.join(', ')}.`);
  }
  return value;
};

const ScenarioCommand = Command.named('scenario')
  .argument('<command>', `One of: ${ScenarioCommands.join(', ')}`, commandOf)
  .option('--fail-at <step>', 'Fail at the step with this id, on the simulated GitHub only')
  .option('--json', 'Write the output as JSON Lines')
  .option('--stop-file <path>', 'Stop before the next step once this file exists')
  .option('--yes', 'Carry out the reset its plan describes');

export const parseScenarioArguments = (
  argv: readonly string[],
): Result<ScenarioArguments, ArgumentsError> => {
  const parsed = ScenarioCommand.parseArguments(argv);
  if (parsed.error !== undefined) {
    return { error: parsed.error };
  }
  const { failAt, stopFile } = parsed.data.options;
  return {
    data: {
      command: parsed.data.positionals[0],
      ...(failAt === undefined ? {} : { failAt }),
      json: parsed.data.options.json === true,
      ...(stopFile === undefined ? {} : { stopFile }),
      yes: parsed.data.options.yes === true,
    },
  };
};
