import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { ReviewLedger } from '@tooling/monorepo/model/github/reviews/ledger';

import type { ClearLedgerQuarantineEnvironment } from './types.mts';

import { originRepositoryOf } from '../../command-options.mts';

import { parseClearLedgerQuarantineArguments } from './arguments.mts';

/**
 * Clears a pull request's quarantine marker from the clear-ledger-quarantine command line, then
 * prints the path the marker named, or null where there was none, and returns the exit status.
 */
export const main = (
  argv: readonly string[],
  { git, ledger }: ClearLedgerQuarantineEnvironment,
): number => {
  const { data, error } = parseClearLedgerQuarantineArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const repository = data.repository ?? originRepositoryOf(git);
  if (repository === null) {
    stdout.error(
      'clear-ledger-quarantine: the repository is not named by --repository or by the origin ' +
        'remote.',
    );
    return 1;
  }
  const cleared = ReviewLedger.clearQuarantine(
    { owner: repository.owner, pullRequest: data.pullRequest, repository: repository.repository },
    ledger,
  );
  if (cleared.error !== undefined) {
    stdout.error(`clear-ledger-quarantine: ${cleared.error.message}`);
    return 1;
  }
  stdout.write(JSON.stringify({ quarantinedPath: cleared.data }, null, 2));
  return 0;
};
