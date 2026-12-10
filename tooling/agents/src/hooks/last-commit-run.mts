import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import type {
  HookSourceLocation,
  HookSourceSnapshotAnswer,
} from '../../../monorepo/src/model/claude/types.mts';
import type { SpawnSyncOptions, SpawnSyncReturns } from 'node:child_process';

import { HeadSourceGit } from '../../../github/src/worktrees/head-source.mts';
import {
  HookFallbackCacheFolder,
  HookFallbackChannel,
  HookFallbackVariable,
} from '../../../monorepo/src/config/hook-fallback.mts';
import { HookSourceSnapshot } from '../../../monorepo/src/model/claude/hook-source-snapshot.mts';

/**
 * Defines the parts of a finished child process's result that a run from the last commit reads.
 */
export type HookChildResult = Pick<
  SpawnSyncReturns<Buffer | string>,
  'error' | 'output' | 'signal' | 'status'
>;

/**
 * Defines the synchronous process spawn a run from the last commit is started through.
 */
export type HookSpawn = (
  command: string,
  args: readonly string[],
  options: SpawnSyncOptions,
) => HookChildResult;

/**
 * Defines the standard input of a run from the last commit: a payload piped in under a time limit,
 * or the terminal's own input with no time limit.
 */
export type LastCommitStdin =
  | { readonly kind: 'inherited'; readonly payload?: never; readonly timeoutMs?: never }
  | { readonly kind: 'piped'; readonly payload: string; readonly timeoutMs: number };

/**
 * Defines where a run from the last commit writes its stdout: to this process's own, or into the
 * result the run returns.
 */
export type LastCommitOutput = 'captured' | 'inherited';

/**
 * Defines a script to run from the last commit's source, with its arguments, environment and
 * standard input.
 */
export interface LastCommitRunRequest {
  readonly argv: readonly string[];
  readonly env: Readonly<Partial<Record<string, string>>>;
  /**
   * The destination of the run's stdout.
   *
   * @default 'inherited'
   */
  readonly output?: LastCommitOutput;
  readonly script: string;
  readonly spawn: HookSpawn;
  readonly stdin: LastCommitStdin;
}

/**
 * Defines how a run from the last commit ended: its process failed to start, exited with a status,
 * or was ended by a signal.
 */
export type LastCommitExit =
  | {
      readonly error: Error;
      readonly kind: 'spawn-failed';
      readonly output?: never;
      readonly signal?: never;
      readonly status?: never;
    }
  | {
      readonly error?: never;
      readonly kind: 'exited';
      readonly output: HookChildResult['output'];
      readonly signal?: never;
      readonly status: number;
    }
  | {
      readonly error?: never;
      readonly kind: 'signaled';
      readonly output?: never;
      readonly signal: HookChildResult['signal'];
      readonly status?: never;
    };

const outputStreamOf = (output: LastCommitOutput): 'inherit' | 'pipe' => {
  switch (output) {
    case 'captured':
      return 'pipe';
    case 'inherited':
      return 'inherit';
  }
};

const stdinOptionsOf = (stdin: LastCommitStdin, output: LastCommitOutput): SpawnSyncOptions => {
  switch (stdin.kind) {
    case 'inherited':
      return { stdio: ['inherit', outputStreamOf(output), 'inherit', 'pipe'] };
    case 'piped':
      return {
        input: stdin.payload,
        stdio: ['pipe', outputStreamOf(output), 'inherit', 'pipe'],
        timeout: stdin.timeoutMs,
      };
  }
};

const exitOf = ({ error, output, signal, status }: HookChildResult): LastCommitExit => {
  if (error !== undefined) {
    return { error, kind: 'spawn-failed' };
  }
  if (status === null) {
    return { kind: 'signaled', signal };
  }
  return { kind: 'exited', output, status };
};

/**
 * Resolves the snapshot of the last commit's source for the checkout at a root, or the reason none
 * is available.
 */
export const lastCommitSourceOf = (root: string): HookSourceSnapshotAnswer =>
  HookSourceSnapshot.at({
    cacheRoot: join(root, ...HookFallbackCacheFolder),
    git: HeadSourceGit.at({ root }),
    root,
  }).ensure();

/**
 * Runs a script with the last commit's source loaded in place of the working tree's, and reports
 * how its process ended.
 */
export const runFromLastCommitSource = (
  source: HookSourceLocation,
  { argv, env, output = 'inherited', script, spawn, stdin }: LastCommitRunRequest,
): LastCommitExit => {
  const preload = fileURLToPath(new URL('./last-commit-source.mts', import.meta.url));
  return exitOf(
    spawn(
      process.execPath,
      [
        '--import',
        pathToFileURL(HookSourceSnapshot.fileIn(source, preload) ?? preload).href,
        script,
        ...argv,
      ],
      {
        ...stdinOptionsOf(stdin, output),
        env: {
          ...env,
          [HookFallbackVariable.Active]: '1',
          [HookFallbackVariable.Root]: source.root,
          [HookFallbackVariable.Snapshot]: source.directory,
        },
      },
    ),
  );
};

/**
 * Lists the lines a run from the last commit wrote on the {@link HookFallbackChannel} stream.
 */
export const lastCommitSignalsIn = (output: HookChildResult['output']): readonly string[] =>
  String(output.at(HookFallbackChannel) ?? '').split('\n');
