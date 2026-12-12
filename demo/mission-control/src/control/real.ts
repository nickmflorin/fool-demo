import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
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
 * Defines a run of live agents this process started with `record run`.
 */
export interface Recording {
  /**
   * Settles when the recorder exits, with its exit code and the last of its error output.
   */
  ended: Promise<{ code: null | number; errors: string[] }>;
  /**
   * The log the recorder writes, which the live screen follows.
   */
  file: string;
  stop: () => void;
}

/**
 * Defines starting and finding the runs live agents record, for the active profile.
 */
export interface LiveRuns {
  /**
   * The log a recording in progress is writing, wherever it was started; null when nothing is
   * recording.
   */
  find: () => Promise<null | string>;
  /**
   * The GitHub repository the agents would work on, as owner/name; null where GitHub is
   * simulated or it cannot be told.
   */
  repository: () => null | string;
  start: () => Recording;
}

/**
 * Builds live runs through the demo's `record` commands, each log written under `runsDir`.
 */
export const createLiveRuns = (
  repoRoot: string,
  profile: () => RunProfile,
  runsDir: string,
): LiveRuns => ({
  find: () => recordedLog(repoRoot, profile()),
  repository: () => {
    try {
      return targetOf(profile().name, [], repoRoot).repo;
    } catch {
      // A profile kept only under --profiles, or a checkout with no GitHub origin, names none.
      return null;
    }
  },
  start: () => {
    mkdirSync(runsDir, { recursive: true });
    const file = join(runsDir, `${new Date().toISOString().replaceAll(':', '-')}.jsonl`);
    const child = spawn(
      'yarn',
      [
        'workspace',
        '@larder/demo',
        'record',
        'run',
        ...profileArgs(repoRoot, profile()),
        '--out',
        file,
      ],
      { cwd: repoRoot, stdio: ['ignore', 'ignore', 'pipe'] },
    );
    const errors: string[] = [];
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      errors.push(...chunk.split('\n').filter(text => text.trim() !== ''));
      errors.splice(0, Math.max(0, errors.length - StderrLines));
    });
    const ended = new Promise<{ code: null | number; errors: string[] }>(resolve => {
      child.on('error', error => resolve({ code: 1, errors: [`Error: ${error.message}`] }));
      child.on('close', code => resolve({ code, errors }));
    });
    // The recorder closes its log on SIGTERM.
    return { ended, file, stop: () => child.kill('SIGTERM') };
  },
});

/**
 * Returns the log `record run` is writing for a profile, from `record status --json`; null where
 * nothing is recording or the command cannot say.
 */
export const recordedLog = (repoRoot: string, profile: RunProfile): Promise<null | string> =>
  new Promise(resolve => {
    const child = spawn(
      'yarn',
      [
        'workspace',
        '@larder/demo',
        'record',
        'status',
        '--json',
        ...profileArgs(repoRoot, profile),
      ],
      { cwd: repoRoot, stdio: ['ignore', 'pipe', 'ignore'] },
    );
    let out = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      out += chunk;
    });
    child.on('error', () => resolve(null));
    child.on('close', () => {
      for (const text of out.split('\n').reverse()) {
        try {
          const value = JSON.parse(text) as { kind?: unknown; log?: unknown };
          if (value.kind === 'record.status') {
            const { log, recording } = value as { log?: unknown; recording?: unknown };
            resolve(recording === true && typeof log === 'string' ? log : null);
            return;
          }
        } catch {
          // A line yarn itself printed.
        }
      }
      resolve(null);
    });
  });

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
