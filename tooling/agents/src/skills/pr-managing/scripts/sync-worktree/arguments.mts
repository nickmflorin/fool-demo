import type { ArgumentsError } from '@larder/node-lib/cli';
import { Command } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';

import type { SyncWorktreeArguments } from './types.mts';

const SyncWorktreeCommand = Command.named('pr-managing:sync-worktree')
  .argument('<branch>', "the pull request's branch whose local worktree is brought level")
  .requiredOption('--session <id>', 'the id of the calling session')
  .option('--dry-run', 'report the decision and change nothing')
  .option(
    '--previous-head <sha>',
    "the branch's head on origin before a rebase rewrote it, whose commits origin already held",
  );

/**
 * Parses the command line of the sync-worktree command.
 */
export const parseSyncWorktreeArguments = (
  argv: readonly string[],
): Result<SyncWorktreeArguments, ArgumentsError> => {
  const { data, error } = SyncWorktreeCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  return {
    data: {
      branch: data.positionals[0],
      isDryRun: data.options.dryRun === true,
      previousHead: data.options.previousHead,
      session: data.options.session,
    },
  };
};
