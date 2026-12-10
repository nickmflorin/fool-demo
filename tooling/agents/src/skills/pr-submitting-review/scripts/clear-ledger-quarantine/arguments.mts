import type { ArgumentsError } from '@larder/node-lib/cli';
import { Command } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';

import type { ClearLedgerQuarantineArguments } from './types.mts';

import { pullRequestOptionOf, repositoryOptionOf } from '../../command-options.mts';

const ClearLedgerQuarantineCommand = Command.named('clear-ledger-quarantine')
  .requiredOption(
    '--pull-request <number>',
    'the pull request whose quarantine marker is cleared',
    pullRequestOptionOf,
  )
  .requiredOption(
    '--confirmed-on-github',
    'confirm that you checked on the pull request which reviews, replies and comments are ' +
      'already posted',
  )
  .option('--repository <owner/name>', 'the repository, else read from origin', repositoryOptionOf);

/**
 * Parses the clear-ledger-quarantine command line, refusing one that carries no confirmation.
 */
export const parseClearLedgerQuarantineArguments = (
  argv: readonly string[],
): Result<ClearLedgerQuarantineArguments, ArgumentsError> => {
  const parsed = ClearLedgerQuarantineCommand.parseArguments(argv);
  if (parsed.error !== undefined) {
    return { error: parsed.error };
  }
  return {
    data: {
      pullRequest: parsed.data.options.pullRequest,
      repository: parsed.data.options.repository ?? null,
    },
  };
};
