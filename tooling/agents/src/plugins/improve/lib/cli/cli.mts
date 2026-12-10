import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { stdout } from '@larder/node-lib/output/stdout';

import type {
  Args,
  CliInput,
  CommandModule,
  EmittedResult,
  Io,
  OptionValue,
  ParsedArgv,
} from './types.mts';
import type { HookHandler, HookRun } from '../hook-runtime/types.mts';

import { runHook } from '../hook-runtime/runtime.mts';
import { createGhIssueSearch } from '../issues/search.mts';

export const GlobalBooleans = [
  'json',
  'force',
  'brief',
  'markdown',
  'clear-examples',
  'all',
  'no-fetch',
  'help',
];
const CommandNamePattern = /^[a-z]+$/;
const HookNamePattern = /^[a-z]+(-[a-z]+)*$/;
const CommandExtensions = ['.mts', '.mjs'];

export const createArgs = (
  positionals: string[],
  options: Record<string, OptionValue[]>,
): Args => ({
  all: key => Object.entries(options).flatMap(([name, values]) => (name === key ? values : [])),
  get: key => (Object.hasOwn(options, key) ? options[key].at(-1) : undefined),
  has: key => Object.hasOwn(options, key),
  options,
  positionals,
});

export const parseArgv = (tokens: readonly string[], booleans: ReadonlySet<string>): ParsedArgv => {
  const positionals: string[] = [];
  const options: Record<string, OptionValue[]> = {};
  const pending = [...tokens];
  for (let token = pending.shift(); token !== undefined; token = pending.shift()) {
    if (token === '--') {
      positionals.push(...pending);
      break;
    }
    if (!token.startsWith('--') || token.length === 2) {
      positionals.push(token);
      continue;
    }
    const equals = token.indexOf('=');
    let key: string;
    let value: OptionValue;
    if (equals > 2) {
      key = token.slice(2, equals);
      value = token.slice(equals + 1);
    } else {
      key = token.slice(2);
      if (booleans.has(key)) {
        value = true;
      } else {
        const next = pending.shift();
        if (next === undefined) {
          return { message: `--${key} needs a value`, ok: false };
        }
        value = next;
      }
    }
    const existing = Object.hasOwn(options, key) ? options[key] : undefined;
    if (existing === undefined) {
      options[key] = [value];
    } else {
      existing.push(value);
    }
  }
  return { args: createArgs(positionals, options), ok: true };
};

export const emit = (result: EmittedResult, { json }: { readonly json: boolean }): void => {
  if (json) {
    const envelope = Object.fromEntries([
      ['ok', result.ok],
      ['message', result.message ?? ''],
      ['data', result.data ?? null],
    ]);
    process.stdout.write(`${JSON.stringify(envelope)}\n`);
  } else if (result.ok) {
    if (result.message) {
      stdout.write(result.message);
    }
    if (result.notice) {
      stdout.warn(`improve: ${result.notice}`);
    }
  } else {
    stdout.error(`improve: ${result.message}`);
  }
  process.exitCode = result.exitCode ?? (result.ok ? 0 : 1);
};

export const clockFrom = (fixed: string | undefined): (() => Date) => {
  if (!fixed) {
    return () => new Date();
  }
  const instant = new Date(fixed);
  return () => new Date(instant.getTime());
};

export const isCommandModule = (value: unknown): value is CommandModule =>
  typeof value === 'object' && value !== null && 'run' in value && typeof value.run === 'function';

export const commandModulePath = (pluginRoot: string, name: string): null | string => {
  if (!CommandNamePattern.test(name)) {
    return null;
  }
  const candidates = CommandExtensions.map(extension =>
    path.join(pluginRoot, 'lib', 'commands', `${name}${extension}`),
  );
  return candidates.find(candidate => fs.existsSync(candidate)) ?? null;
};

const thrownField = (error: unknown, key: 'message' | 'stack'): unknown => {
  if (!error) {
    return error;
  }
  if (typeof error !== 'object') {
    return undefined;
  }
  if (key === 'message') {
    return 'message' in error ? error.message : undefined;
  }
  return 'stack' in error ? error.stack : undefined;
};

const isHookModule = (value: unknown): value is { readonly handler: HookHandler } =>
  typeof value === 'object' &&
  value !== null &&
  'handler' in value &&
  typeof value.handler === 'function';

const runNamedHook = async (
  pluginRoot: string,
  name: string | undefined,
  run: HookRun,
): Promise<void> => {
  const file = path.join(pluginRoot, 'hooks', `${name ?? ''}.mts`);
  if (name === undefined || !HookNamePattern.test(name) || !fs.existsSync(file)) {
    stdout.error(`improve: unknown hook "${name ?? ''}"`);
    process.exitCode = 1;
    return;
  }
  const loaded: unknown = await import(pathToFileURL(file).href);
  if (!isHookModule(loaded)) {
    stdout.error(`improve: the hook module ${name}.mts exports no handler`);
    process.exitCode = 1;
    return;
  }
  await runHook(loaded.handler, run);
};

const dispatch = async ({ argv, cwd, environment, issueSearch }: CliInput): Promise<void> => {
  const tokens = argv.slice(2);
  const json = tokens.includes('--json');
  const first = tokens.at(0);
  const { name, rest } =
    first === undefined || first.startsWith('--')
      ? { name: 'help', rest: tokens }
      : { name: first, rest: tokens.slice(1) };

  const pluginRoot = path.dirname(path.dirname(fs.realpathSync(argv.at(1) ?? '')));
  if (name === 'hook') {
    await runNamedHook(pluginRoot, rest.at(0), { cwd, environment });
    return;
  }
  const modulePath = commandModulePath(pluginRoot, name);
  if (modulePath === null) {
    emit({ message: `unknown command "${name}"; run improve help`, ok: false }, { json });
    return;
  }

  const command: unknown = await import(pathToFileURL(modulePath).href);
  if (!isCommandModule(command)) {
    emit(
      {
        message: `the command module ${path.basename(modulePath)} exports no run function`,
        ok: false,
      },
      { json },
    );
    return;
  }
  const parsed = parseArgv(rest, new Set([...GlobalBooleans, ...(command.booleans ?? [])]));
  if (!parsed.ok) {
    emit(parsed, { json });
    return;
  }

  const io: Io = {
    cwd,
    issueSearch: issueSearch ?? createGhIssueSearch(cwd, environment),
    now: clockFrom(environment.IMPROVE_NOW),
    pluginRoot,
  };
  emit(await command.run(parsed.args, io), { json });
};

export const main = async (input: CliInput): Promise<void> => {
  try {
    await dispatch(input);
  } catch (error) {
    if (input.environment.IMPROVE_DEBUG) {
      stdout.error(String(thrownField(error, 'stack')));
    }
    emit(
      { message: `internal error: ${String(thrownField(error, 'message'))}`, ok: false },
      { json: input.argv.includes('--json') },
    );
  }
};
