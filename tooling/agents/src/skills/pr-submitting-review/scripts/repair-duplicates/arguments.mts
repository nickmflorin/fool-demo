import type { ArgumentsError } from '@larder/node-lib/cli';
import { Command } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';

import type { RepairDuplicatesArguments } from './types.mts';

import { pullRequestOptionOf, repositoryOptionOf } from '../../command-options.mts';

const RepairDuplicatesCommand = Command.named('repair-duplicates')
  .requiredOption(
    '--pull-request <number>',
    'the pull request whose duplicate posts are repaired',
    pullRequestOptionOf,
  )
  .option('--repository <owner/name>', 'the repository, else read from origin', repositoryOptionOf)
  .option('--dry-run', 'print what the repair would do and change nothing');

/**
 * Parses the `repair-duplicates` command line into the pull request to repair, the repository it is
 * on, which is null where `--repository` is not given, and whether `--dry-run` asks for a run that
 * changes nothing.
 */
export const parseRepairDuplicatesArguments = (
  argv: readonly string[],
): Result<RepairDuplicatesArguments, ArgumentsError> => {
  const { data, error } = RepairDuplicatesCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  return {
    data: {
      isDryRun: data.options.dryRun === true,
      pullRequest: data.options.pullRequest,
      repository: data.options.repository ?? null,
    },
  };
};
