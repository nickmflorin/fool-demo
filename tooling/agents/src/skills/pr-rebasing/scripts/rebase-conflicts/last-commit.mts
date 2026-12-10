import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { HookSourceLocation } from '../../../../../../monorepo/src/model/claude/types.mts';

import { HookFallbackVariable } from '../../../../../../monorepo/src/config/hook-fallback.mts';
import { isCodeDefect } from '../../../../hooks/fallback.mts';
import { lastCommitSourceOf, runFromLastCommitSource } from '../../../../hooks/last-commit-run.mts';

interface LastCommitRunOptions {
  readonly argv: readonly string[];
  readonly failure: unknown;
  readonly script: string;
}

const CheckoutRoot = realpathSync(fileURLToPath(new URL('../../../../../../../', import.meta.url)));

const runFromSource = (
  source: HookSourceLocation,
  { argv, failure, script }: LastCommitRunOptions,
): number => {
  /* eslint-disable-next-line no-console -- no structured logger reaches this script. */
  console.warn(`${script} runs from the last commit, as the working tree failed to load.`, failure);
  const exit = runFromLastCommitSource(source, {
    argv,
    env: process.env,
    script,
    spawn: spawnSync,
    stdin: { kind: 'inherited' },
  });
  switch (exit.kind) {
    case 'exited':
      return exit.status;
    case 'signaled':
      return 1;
    case 'spawn-failed':
      /* eslint-disable-next-line no-console -- no structured logger reaches this script. */
      console.warn(`${script} did not run from the last commit.`, exit.error);
      throw failure;
  }
};

/**
 * Runs a script again from the last commit's source, where the working tree's source failed to
 * load, and returns that run's exit status.
 *
 * @throws {unknown}
 *   The load failure, where it is no defect in the code, where the run already comes from the last
 *   commit, or where that commit's source cannot be had.
 */
export const exitStatusFromLastCommit = (options: LastCommitRunOptions): number => {
  if (process.env[HookFallbackVariable.Active] !== undefined || !isCodeDefect(options.failure)) {
    throw options.failure;
  }
  const source = lastCommitSourceOf(CheckoutRoot);
  switch (source.kind) {
    case 'available':
      return runFromSource(source, options);
    case 'unavailable':
      process.stderr.write(
        `${options.script} did not run from the last commit: ${source.reason}\n`,
      );
      throw options.failure;
  }
};
