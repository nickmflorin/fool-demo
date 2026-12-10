import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';

import { afterEach } from 'vitest';

export class UnitTestProcessError extends Error {
  public readonly attempt: string;
  public readonly caller: string;

  public constructor(attempt: string, caller: string, options?: ErrorOptions) {
    super(
      `A unit test started a process through ${attempt}` +
        (caller === '' ? '. ' : `, called from ${caller}. `) +
        'Per ' +
        '.rule-library/testing/unit-test-scope.md a unit test never runs git or any other ' +
        'real process: fake the runner, or move the case to an integration suite.',
      options,
    );
    this.name = 'UnitTestProcessError';
    this.attempt = attempt;
    this.caller = caller;
  }
}

export const GuardedMethods = [
  'exec',
  'execFile',
  'execFileSync',
  'execSync',
  'fork',
  'spawn',
  'spawnSync',
] as const;

const CommandPreviewLength = 80;

const CallerFrameCount = 3;

const { pathname } = new URL(import.meta.url);

const refusedSpawns: string[] = [];

const commandLineOf = ([command, args]: readonly unknown[]): string =>
  [String(command), ...(Array.isArray(args) ? args.map(String) : [])]
    .join(' ')
    .slice(0, CommandPreviewLength);

const callerOf = (stack: string): string =>
  stack
    .split('\n')
    .slice(1)
    .filter(frame => !frame.includes(pathname) && !frame.includes('node:'))
    .slice(0, CallerFrameCount)
    .map(frame => frame.trim().replace(/^at /, '').replace(`${process.cwd()}/`, ''))
    .join(' < ');

const refusing =
  (method: (typeof GuardedMethods)[number]) =>
  (...args: unknown[]): never => {
    const caller = callerOf(String(new Error('the refused call site').stack));
    refusedSpawns.push(`child_process.${method} (${commandLineOf(args)}) from ${caller}`);
    throw new UnitTestProcessError(`child_process.${method}`, caller);
  };

export const takeRefusedSpawns = (): readonly string[] => refusedSpawns.splice(0);

export const failOnRefusedSpawns = (): void => {
  const drained = refusedSpawns.splice(0);
  if (drained.length > 0) {
    throw new UnitTestProcessError(drained.join(', '), '');
  }
};

Object.assign(
  childProcess,
  Object.fromEntries(GuardedMethods.map(method => [method, refusing(method)])),
);

afterEach(failOnRefusedSpawns);

syncBuiltinESMExports();
