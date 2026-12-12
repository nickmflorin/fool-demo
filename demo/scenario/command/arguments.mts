import type { ArgumentsError } from '@larder/node-lib/cli';
import { Command, InvalidArgumentError } from '@larder/node-lib/cli';
import type { Result } from '@larder/node-lib/errors';

export const ScenarioCommands = ['issues', 'mark-base', 'reset', 'seed', 'status'] as const;

export type ScenarioCommandName = (typeof ScenarioCommands)[number];

export interface ScenarioArguments {
  readonly command: ScenarioCommandName;
  readonly json: boolean;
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
  .option('--json', 'Write the output as JSON Lines')
  .option('--yes', 'Carry out the reset its plan describes');

export const parseScenarioArguments = (
  argv: readonly string[],
): Result<ScenarioArguments, ArgumentsError> => {
  const parsed = ScenarioCommand.parseArguments(argv);
  if (parsed.error !== undefined) {
    return { error: parsed.error };
  }
  return {
    data: {
      command: parsed.data.positionals[0],
      json: parsed.data.options.json === true,
      yes: parsed.data.options.yes === true,
    },
  };
};
