#!/usr/bin/env node
/**
 * Counts one ESLint rule's findings in every workspace, each measured in a process of its own.
 *
 * V8 ran out of heap when one process held every workspace's type program.
 *
 * Arguments:
 *
 * - `<ruleId>`: the rule to count, such as `larder/no-finite-set-branching`
 * - `--json`: prints the census as JSON rather than a table
 * - `--workspace <name-or-path>`: counts only the named workspace, and may be repeated
 * - `--max-old-space-size <mb>`: sets the heap limit in megabytes each workspace's process runs
 *   under
 *
 * @example
 * yarn eslint:rule-census larder/no-finite-set-branching
 *
 * @example
 * yarn eslint:rule-census larder/no-finite-set-branching --json --workspace api
 *
 * @example
 * yarn eslint:rule-census larder/no-finite-set-branching --max-old-space-size 4096
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { workTreeRootOf } from '@tooling/github/checkouts';
import type { RuleCensusRunner } from '@tooling/monorepo/model';
import { Repository, RuleCensus } from '@tooling/monorepo/model';

const DefaultMaxOldSpaceSize = 8192;

const Usage =
  'Usage: eslint-rule-census <ruleId> [--json] [--max-old-space-size <mb>] ' +
  '[--workspace <name-or-path> ...]\n';

const MeasureRulePath = fileURLToPath(new URL('../measure-rule/exec.mts', import.meta.url));

const subprocessRunner = (maxOldSpaceSize: number): RuleCensusRunner => ({
  run: ({ directory, ruleId }) =>
    new Promise(resolvePromise => {
      const child = spawn(
        process.execPath,
        [...process.execArgv, `--max-old-space-size=${maxOldSpaceSize}`, MeasureRulePath, ruleId],
        { cwd: directory },
      );
      const stdout: Buffer[] = [];
      const stderr: Buffer[] = [];
      child.stdout.on('data', (chunk: Buffer) => stdout.push(chunk));
      child.stderr.on('data', (chunk: Buffer) => stderr.push(chunk));
      child.on('error', error => {
        resolvePromise({ exitCode: null, signal: null, stderr: error.message, stdout: '' });
      });
      child.on('close', (exitCode, signal) => {
        resolvePromise({
          exitCode,
          signal,
          stderr: Buffer.concat(stderr).toString('utf8'),
          stdout: Buffer.concat(stdout).toString('utf8'),
        });
      });
    }),
});

const failUsage = (message: string): void => {
  process.stderr.write(`eslint-rule-census: ${message}\n${Usage}`);
  process.exitCode = 2;
};

const parseCensusArguments = (args: readonly string[]) => {
  try {
    return parseArgs({
      allowPositionals: true,
      args: [...args],
      options: {
        json: { type: 'boolean' },
        'max-old-space-size': { type: 'string' },
        workspace: { multiple: true, type: 'string' },
      },
    });
  } catch (error) {
    if (error instanceof TypeError) {
      failUsage(error.message);
      return null;
    }
    throw error;
  }
};

const runCensus = async (args: readonly string[]): Promise<void> => {
  const parsed = parseCensusArguments(args);
  if (parsed === null) {
    return;
  }
  const ruleId = parsed.positionals.length === 1 ? parsed.positionals.at(0) : undefined;
  const maxOldSpaceSize = Number(parsed.values['max-old-space-size'] ?? DefaultMaxOldSpaceSize);
  if (ruleId === undefined) {
    failUsage('exactly one rule id is required');
    return;
  }
  if (!Number.isInteger(maxOldSpaceSize) || maxOldSpaceSize <= 0) {
    failUsage('--max-old-space-size takes a whole number of megabytes');
    return;
  }
  const cwd = process.cwd();
  const root = workTreeRootOf(cwd);
  const { targets, unmatched } = RuleCensus.targetsOf({
    requested: parsed.values.workspace ?? [],
    root,
    workspaces: Repository.at(root, { cwd }).workspaces,
  });
  if (unmatched.length > 0) {
    failUsage(`--workspace names no workspace: ${unmatched.join(', ')}`);
    return;
  }
  const census = await RuleCensus.measure({
    onMeasured: row => {
      process.stderr.write(`${row.name}: ${row.total} findings (${row.status})\n`);
      if (row.failure !== null) {
        process.stderr.write(`${row.stderr}\n`);
      }
    },
    ruleId,
    runner: subprocessRunner(maxOldSpaceSize),
    targets,
  });
  process.stdout.write(
    `${parsed.values.json === true ? JSON.stringify(census.json, null, 2) : census.text}\n`,
  );
  process.exitCode = census.exitCode;
};

await runCensus(process.argv.slice(2));
