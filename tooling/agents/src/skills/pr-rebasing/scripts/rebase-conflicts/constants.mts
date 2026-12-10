import { Command } from '@larder/node-lib/cli';

/**
 * Defines the subcommands of the rebase-conflicts script.
 */
export const RebaseConflictsCommand = Object.freeze({
  Dropped: 'dropped',
  Predict: 'predict',
  Report: 'report',
  Resolve: 'resolve',
} as const);

export type RebaseConflictsCommand =
  (typeof RebaseConflictsCommand)[keyof typeof RebaseConflictsCommand];

/**
 * Defines the values of {@link RebaseConflictsCommand} as a list.
 */
export const RebaseConflictsCommands = Object.values(RebaseConflictsCommand);

/**
 * Defines the rebase-conflicts command line, whose one positional names the subcommand and whose
 * flags are those of every subcommand together.
 */
export const RebaseConflictsCommandLine = Command.named('rebase-conflicts')
  .argument('[command]')
  .option('--base <ref>')
  .option('--head <ref>')
  .option('--json')
  .option('--new-base <ref>')
  .option('--old-base <ref>')
  .option('--old-head <ref>');
