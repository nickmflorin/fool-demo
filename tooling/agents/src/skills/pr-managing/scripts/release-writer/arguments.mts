import type { ArgumentsError } from '@larder/node-lib/cli';
import { Command } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';

import type { ReleaseWriterArguments } from './types.mts';

const ReleaseWriterCommand = Command.named('pr-managing:release-writer')
  .requiredOption('--worktree <path>', "the writer's throwaway worktree")
  .requiredOption('--scratch-branch <name>', 'the scratch branch the worktree was created on')
  .requiredOption('--branch <name>', "the pull request's branch the writer pushed to")
  .requiredOption('--head <sha>', 'the head the writer reported');

/**
 * Parses the command line of the release-writer command.
 */
export const parseReleaseWriterArguments = (
  argv: readonly string[],
): Result<ReleaseWriterArguments, ArgumentsError> => {
  const { data, error } = ReleaseWriterCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  return {
    data: {
      branch: data.options.branch,
      head: data.options.head,
      scratchBranch: data.options.scratchBranch,
      worktree: data.options.worktree,
    },
  };
};
