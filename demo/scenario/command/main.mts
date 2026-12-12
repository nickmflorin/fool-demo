import { existsSync } from 'node:fs';

import { ArgumentsErrorKind, exitStatusOf } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';

import type { ScenarioArguments } from './arguments.mts';
import type { RepositoryCoordinates } from '../../clients/repository-content.mts';
import type { Line, ScenarioOptions } from '../types.mts';

import { ScenarioRepositoryName } from '../content.mts';
import { ScenarioError } from '../errors.mts';
import { reporterOf } from '../reporter.mts';
import { Scenario } from '../scenario.mts';

import { parseScenarioArguments } from './arguments.mts';

const JsonFlag = '--json';

export interface ScenarioEnvironment extends Omit<
  ScenarioOptions,
  'failAt' | 'isStopped' | 'report' | 'repository'
> {
  /**
   * Whether the commands act on the local fake GitHub.
   */
  readonly isSimulated: boolean;
  /**
   * The repository the checkout's origin names, or null where it names none on GitHub.
   */
  readonly repository: null | RepositoryCoordinates;
  /**
   * Values no output line may carry.
   */
  readonly secrets: readonly string[];
  readonly writeError: (text: string) => void;
  readonly writeOutput: (text: string) => void;
}

/**
 * Reports the repository's `status` line once a command that changed it has succeeded, so a reader
 * such as Mission Control sees the state it left without running `status` again. A status read that
 * fails leaves the command's own result as it was.
 */
const withStatusAfter = (
  scenario: Scenario,
  result: Result<string, Error>,
): Result<string, Error> => {
  if (result.error === undefined) {
    scenario.status();
  }
  return result;
};

const run = (scenario: Scenario, { command, yes }: ScenarioArguments): Result<string, Error> => {
  switch (command) {
    case 'issues': {
      return scenario.issues();
    }
    case 'mark-base': {
      return scenario.markBase();
    }
    case 'reset': {
      return yes ? withStatusAfter(scenario, scenario.reset(true)) : scenario.reset(false);
    }
    case 'restart': {
      return yes ? withStatusAfter(scenario, scenario.restart(true)) : scenario.restart(false);
    }
    case 'seed': {
      return withStatusAfter(scenario, scenario.seed());
    }
    case 'status': {
      return scenario.status();
    }
  }
};

const attempt = (scenario: Scenario, parsed: ScenarioArguments): Result<string, Error> => {
  try {
    return run(scenario, parsed);
  } catch (error) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
};

/**
 * Runs one scenario command and returns its exit status: 0 where it succeeded, 1 where it failed
 * and 2 where its arguments were invalid.
 */
export const main = (
  argv: readonly string[],
  { isSimulated, repository, secrets, writeError, writeOutput, ...options }: ScenarioEnvironment,
): 0 | 1 | 2 => {
  const parsed = parseScenarioArguments(argv);
  if (parsed.error !== undefined) {
    switch (parsed.error.kind) {
      case ArgumentsErrorKind.Help: {
        return exitStatusOf(parsed.error, { error: writeError, out: writeOutput });
      }
      case ArgumentsErrorKind.Invalid: {
        if (!argv.includes(JsonFlag)) {
          return exitStatusOf(parsed.error, { error: writeError, out: writeOutput });
        }
        reporterOf({ json: true, secrets, write: writeOutput })({
          error: parsed.error.message,
          kind: 'failed',
        });
        return 2;
      }
    }
  }
  const report: (line: Line) => void = reporterOf({
    json: parsed.data.json,
    secrets,
    write: writeOutput,
  });
  if (repository?.repo !== ScenarioRepositoryName) {
    report({
      error: `This checkout's origin is not the ${ScenarioRepositoryName} repository.`,
      kind: 'failed',
    });
    return 1;
  }
  if (parsed.data.failAt !== undefined && !isSimulated) {
    report({ error: '--fail-at works on the simulated GitHub only.', kind: 'failed' });
    return 2;
  }
  const result = attempt(
    Scenario.of({
      ...options,
      ...(parsed.data.failAt === undefined ? {} : { failAt: parsed.data.failAt }),
      isStopped: () => parsed.data.stopFile !== undefined && existsSync(parsed.data.stopFile),
      report,
      repository,
    }),
    parsed.data,
  );
  if (result.error !== undefined) {
    const fix = result.error instanceof ScenarioError ? result.error.fix : undefined;
    report({
      error: result.error.message,
      ...(fix === undefined ? {} : { fix }),
      kind: 'failed',
    });
    return 1;
  }
  report({ kind: 'done', summary: result.data });
  return 0;
};
