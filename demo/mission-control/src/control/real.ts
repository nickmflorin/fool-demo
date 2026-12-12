import { spawn } from 'node:child_process';

import type { Line, ScenarioControl } from './contract.ts';

/**
 * Lines of the command's error output kept for the failure card.
 */
const StderrLines = 6;

const isLine = (value: unknown): value is Line => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const kind = (value as { kind?: unknown }).kind;
  return (
    kind === 'step' || kind === 'status' || kind === 'plan' || kind === 'done' || kind === 'failed'
  );
};

/**
 * The real control: each command is `yarn workspace @larder/demo scenario <command> --json --profile <active>`, run
 * from the repository root, its JSON Lines handed over as they arrive. A simulated profile sends it to the local fake
 * GitHub, a real one to github.com; it is the only part of Mission Control that reaches the network.
 */
export const createScenarioControl = (
  repoRoot: string,
  profile: () => string,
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
      '--profile',
      profile(),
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
            : { error: errors.join(' · ') || `the command exited with ${code}`, kind: 'failed' },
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
