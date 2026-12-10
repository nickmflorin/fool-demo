import { ArgumentsError, ArgumentsErrorKind, Command } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';

import type { RescueWorktreeArguments } from './types.mts';

import { RescueWorktreeCommandKind, RescueWorktreeListTarget } from './constants.mts';

const RescueWorktreeCommand = Command.named('rescue-worktree')
  .argument('<target>', `the branch to rescue, or ${RescueWorktreeListTarget} to list rescue refs`)
  .argument(
    '[branch]',
    `with ${RescueWorktreeListTarget}, the one branch whose rescue refs are listed`,
  )
  .option('--session <id>', 'the id of the session asking, which a rescue needs');

const invalid = (detail: string): Result<never, ArgumentsError> => ({
  error: new ArgumentsError({ detail, kind: ArgumentsErrorKind.Invalid }),
});

/**
 * Parses the `rescue-worktree` command line into either the rescue of one branch or the listing of
 * rescue refs.
 */
export const parseRescueWorktreeArguments = (
  argv: readonly string[],
): Result<RescueWorktreeArguments, ArgumentsError> => {
  const { data, error } = RescueWorktreeCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  const [target, branch] = data.positionals;
  if (target === RescueWorktreeListTarget) {
    return { data: { branch: branch ?? null, kind: RescueWorktreeCommandKind.List } };
  }
  if (branch !== undefined) {
    return invalid(`only ${RescueWorktreeListTarget} takes a second argument.`);
  }
  if (data.options.session === undefined || data.options.session === '') {
    return invalid('--session needs the id of the session asking for the rescue.');
  }
  return {
    data: { branch: target, kind: RescueWorktreeCommandKind.Rescue, session: data.options.session },
  };
};
