import type { ArgumentsError } from '@larder/node-lib/cli';
import { Command, InvalidArgumentError } from '@larder/node-lib/cli';
import type { Result } from '@larder/node-lib/errors';

export const ScenarioCommands = ['mark-base', 'peer-respond', 'reset', 'seed', 'status'] as const;

export type ScenarioCommandName = (typeof ScenarioCommands)[number];

export interface ScenarioArguments {
  readonly command: ScenarioCommandName;
  readonly intervalSeconds: number;
  readonly json: boolean;
  readonly timeoutMinutes: number;
  readonly yes: boolean;
}

const DefaultIntervalSeconds = 15;

const DefaultTimeoutMinutes = 30;

const isScenarioCommand = (value: string): value is ScenarioCommandName =>
  ScenarioCommands.some(command => command === value);

const commandOf = (value: string): ScenarioCommandName => {
  if (!isScenarioCommand(value)) {
    throw new InvalidArgumentError(`Expected one of: ${ScenarioCommands.join(', ')}.`);
  }
  return value;
};

const positiveNumberOf = (value: string): number => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new InvalidArgumentError('Expected a positive number.');
  }
  return parsed;
};

const ScenarioCommand = Command.named('scenario')
  .argument('<command>', `One of: ${ScenarioCommands.join(', ')}`, commandOf)
  .option('--json', 'Write the output as JSON Lines')
  .option('--yes', 'Carry out the reset its plan describes')
  .option(
    '--timeout-minutes <minutes>',
    'Minutes peer-respond waits for the review',
    positiveNumberOf,
  )
  .option(
    '--interval-seconds <seconds>',
    'Seconds between the reads peer-respond makes while it waits',
    positiveNumberOf,
  );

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
      intervalSeconds: parsed.data.options.intervalSeconds ?? DefaultIntervalSeconds,
      json: parsed.data.options.json === true,
      timeoutMinutes: parsed.data.options.timeoutMinutes ?? DefaultTimeoutMinutes,
      yes: parsed.data.options.yes === true,
    },
  };
};
