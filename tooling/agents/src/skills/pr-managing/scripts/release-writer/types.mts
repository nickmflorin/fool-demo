import type { Output } from '@larder/node-lib/cli';
import type { IWriterWorktreeGit } from '@tooling/monorepo/model';

/**
 * Defines the parsed command line of the release-writer command.
 */
export interface ReleaseWriterArguments {
  readonly branch: string;
  readonly head: string;
  readonly scratchBranch: string;
  readonly worktree: string;
}

/**
 * Defines the process inputs the release-writer command runs with.
 */
export interface ReleaseWriterEnvironment {
  readonly checkoutRoot: string;
  readonly git: IWriterWorktreeGit;
  readonly output: Output;
  readonly stamp: () => string;
}
