import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import type { RunProfile } from '../profiles.ts';
import type { Line, ScenarioControl } from './contract.ts';

import { targetOf } from '../../../sim/target.mts';

/**
 * Defines the lines of the command's error output kept, to find its message in.
 */
const StderrLines = 200;

/**
 * Returns the message a command that crashed printed: its last `Error:` line, else its last line
 * that is not a stack frame.
 */
export const crashMessage = (lines: readonly string[]): null | string => {
  const trimmed = lines.map(line => line.trim()).filter(line => line !== '');
  const error = trimmed.filter(line => /^([A-Za-z]*Error|error)\b[:\s]/.test(line)).pop();
  return error ?? trimmed.filter(line => !line.startsWith('at ')).pop() ?? null;
};

/**
 * Returns the flags that name the profile to the demo's commands: `--profile` where the checkout
 * ships a file of that name, else `--github`, so a profile kept only under `--profiles <dir>` still
 * reaches the GitHub it names.
 */
export const profileArgs = (repoRoot: string, profile: RunProfile): string[] =>
  existsSync(join(repoRoot, 'demo', 'profiles', `${profile.name}.json`))
    ? ['--profile', profile.name]
    : ['--github', profile.github];

/**
 * Returns the GitHub repository a profile's agents work on, as owner/name, or null where GitHub is
 * simulated or it cannot be told: a profile kept only under --profiles, or a checkout with no
 * GitHub origin, names none.
 */
export const repositoryOf = (repoRoot: string, profile: RunProfile): null | string => {
  try {
    return targetOf(profile.name, [], repoRoot).repo;
  } catch {
    return null;
  }
};

const isLine = (value: unknown): value is Line => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const kind = (value as { kind?: unknown }).kind;
  return (
    kind === 'step' ||
    kind === 'steps' ||
    kind === 'status' ||
    kind === 'plan' ||
    kind === 'done' ||
    kind === 'failed'
  );
};

/**
 * Builds the real control: each command is
 * `yarn workspace @larder/demo scenario <command> --json --profile <active>`, run from the
 * repository root, its JSON Lines handed over as they arrive. A simulated profile sends it to the
 * local fake GitHub, a real one to github.com; it is the only part of Mission Control that reaches
 * the network.
 */
export const createScenarioControl = (
  repoRoot: string,
  profile: () => RunProfile,
): ScenarioControl => ({
  // The real command names its steps as it goes, so the checklist grows from its lines.
  expectedSteps: () => [],
  name: 'the demo repository',
  run: (command, options, onLine) => {
    const args = [
      'workspace',
      '@larder/demo',
      'scenario',
      command,
      '--json',
      ...profileArgs(repoRoot, profile()),
      ...(command === 'reset' && options.yes ? ['--yes'] : []),
    ];
    const child = spawn('yarn', args, { cwd: repoRoot, stdio: ['ignore', 'pipe', 'pipe'] });
    let ended = false;
    let pending = '';
    const errors: string[] = [];
    const deliver = (line: Line): void => {
      if (ended) {
        return;
      }
      if (line.kind === 'done' || line.kind === 'failed') {
        ended = true;
      }
      onLine(line);
    };
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      const lines = (pending + chunk).split('\n');
      pending = lines.pop() ?? '';
      for (const text of lines) {
        try {
          const value: unknown = JSON.parse(text);
          if (isLine(value)) {
            deliver(value);
          }
        } catch {
          // A line yarn itself printed, not the command's JSON.
        }
      }
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      errors.push(...chunk.split('\n').filter(text => text.trim() !== ''));
      errors.splice(0, Math.max(0, errors.length - StderrLines));
    });
    child.on('error', error =>
      deliver({ error: `yarn could not start: ${error.message}`, kind: 'failed' }),
    );
    child.on('close', code => {
      if (!ended) {
        deliver(
          code === 0
            ? { kind: 'done', summary: 'Finished.' }
            : { error: crashMessage(errors) ?? `the command exited with ${code}`, kind: 'failed' },
        );
      }
    });
    return {
      cancel: () => {
        ended = true;
        child.kill('SIGTERM');
      },
    };
  },
  standIn: false,
});
