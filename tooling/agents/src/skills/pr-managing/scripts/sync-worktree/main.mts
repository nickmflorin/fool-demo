import type { Output } from '@larder/node-lib/cli';
import { exitStatusOf } from '@larder/node-lib/cli';
import { BranchWorktreeSync, BranchWorktreeSyncKind } from '@tooling/monorepo/model';

import type { SyncWorktreeArguments, SyncWorktreeEnvironment } from './types.mts';

import { parseSyncWorktreeArguments } from './arguments.mts';
import { DryRunNotice, SyncWorktreeExitStatus } from './constants.mts';

const printLines = (lines: readonly string[], output: Output): void => {
  for (const line of lines) {
    output.log(line);
  }
};

const syncWorktree = (
  { branch, isDryRun, previousHead, session }: SyncWorktreeArguments,
  { git, home, now, output, readLiveSessions }: SyncWorktreeEnvironment,
): 0 | 1 | 3 => {
  const sync = BranchWorktreeSync.of({
    branch,
    git,
    home,
    now,
    previousHead,
    readLiveSessions: () => readLiveSessions(home),
    selfSessionId: session,
  });
  switch (sync.decision.kind) {
    case BranchWorktreeSyncKind.Level:
    case BranchWorktreeSyncKind.NoWorktree:
      printLines(sync.lines, output);
      return 0;
    case BranchWorktreeSyncKind.Report:
      printLines(sync.lines, output);
      return SyncWorktreeExitStatus.LeftBehind;
    case BranchWorktreeSyncKind.Reset: {
      if (isDryRun) {
        printLines([...sync.lines, DryRunNotice], output);
        return 0;
      }
      const reset = sync.reset(sync.decision);
      if (reset.error !== undefined) {
        output.error(reset.error.message);
        return SyncWorktreeExitStatus.ResetFailed;
      }
      printLines(sync.lines, output);
      return 0;
    }
  }
};

/**
 * Brings a branch's local worktree level from the command line, or reports why it is left behind.
 *
 * @param {readonly string[]} argv The command's arguments, without the node binary and the script.
 * @param {SyncWorktreeEnvironment} environment What the command reads and acts on outside itself.
 *
 * @returns {0 | 1 | 2 | 3}
 *   The exit status: 0 where the worktree is level, absent or reset, 1 where the reset failed, 2 on
 *   a usage error and 3 where the worktree is left behind.
 */
export const main = (
  argv: readonly string[],
  environment: SyncWorktreeEnvironment,
): 0 | 1 | 2 | 3 => {
  const parsed = parseSyncWorktreeArguments(argv);
  if (parsed.error !== undefined) {
    return exitStatusOf(parsed.error, {
      error: text => environment.output.error(text),
      out: text => environment.output.log(text),
    });
  }
  return syncWorktree(parsed.data, environment);
};
