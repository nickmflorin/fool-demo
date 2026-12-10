import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { stdout } from '@larder/node-lib/output/stdout';
import { field, readStdin } from '@tooling/lib/claude-hooks';

import type { HookHandler, HookInput, HookRun } from './types.mts';
import type { LoadedEntry } from '../ledger/types.mts';

export const PluginRoot = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
export const CliPath = path.join(PluginRoot, 'bin', 'improve');
export const ProtocolTemplatePath = path.join(PluginRoot, 'templates', 'protocol.md');

const hookInputOf = (value: unknown): HookInput => {
  if (typeof value !== 'object' || value === null) {
    throw new TypeError(
      `the hook input is ${value === null ? 'null' : typeof value}, not an object`,
    );
  }
  return {
    cwd: field(value, 'cwd'),
    prompt: field(value, 'prompt'),
    session_id: field(value, 'session_id'),
    stop_hook_active: field(value, 'stop_hook_active'),
    tool_input: field(value, 'tool_input'),
    tool_name: field(value, 'tool_name'),
  };
};

export const describeCorruptedEntry = (entry: LoadedEntry): string => {
  const error = entry.findings.find(finding => finding.severity === 'error');
  return `${entry.rel} ${error?.field || '(file)'}: ${error?.message ?? 'unusable'}`;
};

/**
 * Returns the message text of a thrown value: an `Error`'s message, or the string form of anything
 * else.
 */
export const describeThrown = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const handle = async (handler: HookHandler, { cwd, environment }: HookRun): Promise<void> => {
  const parsed: unknown = JSON.parse(await readStdin(process.stdin));
  const input = hookInputOf(parsed);
  const now = environment.IMPROVE_NOW ? new Date(environment.IMPROVE_NOW) : new Date();
  const output = await handler(input, { cwd, environment, now });
  if (output.stdout) {
    process.stdout.write(output.stdout);
  }
  for (const line of output.stderr ?? []) {
    stdout.warn(`improve: ${line}`);
  }
};

export const runHook = async (handler: HookHandler, run: HookRun): Promise<void> => {
  try {
    await handle(handler, run);
  } catch (error) {
    stdout.error(`improve: hook failed: ${describeThrown(error)}`);
    if (run.environment.IMPROVE_DEBUG && error instanceof Error) {
      stdout.error(error.stack);
    }
  }
  process.exitCode = 0;
};
