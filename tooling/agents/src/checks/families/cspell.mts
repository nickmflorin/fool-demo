import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { relative } from 'node:path';

import { resolveLocalBinary } from '@tooling/lib/fs';

import type { CheckOutcome, CheckRun } from './outcome.mts';

import { couldNotRun, EmptyOutcome } from './outcome.mts';

/**
 * Defines the procedure the agent follows per unknown word, in the order the rungs are tried.
 *
 * The rungs are ordered by durability: a respell fixes the text, a dictionary entry teaches every
 * checkout, a disable teaches one line. Which rung applies is decided by what the word is, which is
 * why no tool makes the choice and the sweep reports rather than fixes.
 */
export const SpellingLadder = [
  'Per word, in this order; the full rule is',
  'docs/wiki/practices/code-quality/guardrails/spelling.md:',
  '1. A misspelling: fix it. Prefer rewriting with real words (hyphenate a mashed pair:',
  '   "boolean-ish") over any suppression or dictionary entry.',
  '2. A real English word, a recognizable technical/vendor/domain term, or the name of',
  '   something in code: add it to tooling/cspell/src/dictionaries/base.txt, lowercase,',
  '   in sorted position (`yarn dictionary:check` verifies). Never add a deliberate',
  '   misspelling.',
  '3. A one-line non-word in a code file (fixture noise, an encoded value, a deliberate stem):',
  '   `// cspell:disable-next-line` (or `#`) on its own line directly above. Never a block or',
  '   file-level disable.',
  '4. A non-word recurring through one file, and every markdown suppression: a top-of-file',
  '   `cspell:ignore <words>` comment (`<!-- cspell:ignore word -->` in markdown).',
].join('\n');

interface CspellProcessResult {
  readonly status: null | number;
  readonly stderr: string;
  readonly stdout: string;
}

interface SpawnCspellOptions {
  readonly args: readonly string[];
  readonly binary: string;
  readonly cwd: string;
}

const spawnCspell = ({ args, binary, cwd }: SpawnCspellOptions): Promise<CspellProcessResult> =>
  new Promise(resolve => {
    const child = spawn(binary, args, { cwd });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });
    child.on('error', error => resolve({ status: null, stderr: error.message, stdout }));
    child.on('close', status => resolve({ status, stderr, stdout }));
  });

/**
 * Defines the parts of {@link runCspell} that a caller may replace.
 */
export interface RunCspellOptions {
  /**
   * The spawner that runs the cspell process, used in place of the default one when supplied.
   */
  readonly spawn?: typeof spawnCspell;
}

/**
 * Runs CSpell over the files and returns the unknown-word lines it reported, each naming its file
 * relative to the checkout root.
 *
 * Two of CSpell's own behaviors fix how the run reads it:
 *
 * 1. **Ignored files**: CSpell skips a file git ignores without reporting it, so a local file the
 *    caller chose would otherwise go unchecked with no word of it.
 * 2. **Exit status**: status 1 means CSpell found an unknown word, so any other status is a checker
 *    that could not run.
 *
 * @param {CheckRun} run The files, checkout and trigger.
 * @param {RunCspellOptions} [options={}] The parts of the run to replace.
 *
 * @returns {Promise<CheckOutcome>}
 *   The finding lines, one per occurrence; empty when the files are clean.
 */
export const runCspell = async (
  run: CheckRun,
  options: RunCspellOptions = {},
): Promise<CheckOutcome> => {
  if (run.files.length === 0) {
    return EmptyOutcome;
  }
  const binary = resolveLocalBinary(run.launchRoot, 'cspell');
  if (!existsSync(binary)) {
    return couldNotRun(run, 'cspell skipped: no binary in the launch checkout');
  }
  const spawned = await (options.spawn ?? spawnCspell)({
    args: [
      'lint',
      '--no-progress',
      '--no-summary',
      '--relative',
      '--no-color',
      '--no-gitignore',
      '--cache',
      '--cache-strategy',
      'content',
      '--cache-location',
      '.cspellcache',
      ...run.files.map(file => relative(run.root, file)),
    ],
    binary,
    cwd: run.root,
  });
  if (spawned.status === 0) {
    return { ...EmptyOutcome, passed: run.files };
  }
  if (spawned.status !== 1) {
    return couldNotRun(run, `cspell could not run: ${spawned.stderr.trim()}`);
  }
  const findings = spawned.stdout.split('\n').filter(line => line.includes('Unknown word'));
  const flagged = new Set(findings.map(line => line.slice(0, line.indexOf(':'))));
  return {
    ...EmptyOutcome,
    findings,
    guidance: findings.length > 0 ? SpellingLadder : '',
    passed: run.files.filter(file => !flagged.has(relative(run.root, file))),
  };
};
