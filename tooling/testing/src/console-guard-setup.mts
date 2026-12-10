import { inspect } from 'node:util';

import { afterEach, beforeEach } from 'vitest';

const MessageLimit = 300;

export class UnassertedConsoleOutputError extends Error {
  public readonly output: readonly string[];

  public constructor(output: readonly string[], options?: ErrorOptions) {
    super(
      `A unit test printed console output it did not assert: ${output.join(' | ')}. Per ` +
        '.rule-library/testing/unit-test-scope.md a unit test asserts every error and ' +
        'warning it provokes: spy on the console method or the logger, assert the call, ' +
        'or remove the cause.',
      options,
    );
    this.name = 'UnassertedConsoleOutputError';
    this.output = output;
  }
}

const unasserted: string[] = [];

const describeArgument = (value: unknown): string => {
  if (typeof value === 'string') {
    return value;
  }
  return value instanceof Error ? `${value.name}: ${value.message}` : inspect(value, { depth: 1 });
};

const recorderOf =
  (method: 'error' | 'warn') =>
  (...args: unknown[]): void => {
    unasserted.push(
      `console.${method}: ${args.map(describeArgument).join(' ')}`.slice(0, MessageLimit),
    );
  };

const recordError = recorderOf('error');

const recordWarn = recorderOf('warn');

export const takeUnassertedOutput = (): readonly string[] => unasserted.splice(0);

export const failOnUnassertedOutput = (): void => {
  const drained = unasserted.splice(0);
  if (drained.length > 0) {
    throw new UnassertedConsoleOutputError(drained);
  }
};

const install = (): void => {
  Object.assign(console, { error: recordError, warn: recordWarn });
};

install();

beforeEach(install);

afterEach(failOnUnassertedOutput);
