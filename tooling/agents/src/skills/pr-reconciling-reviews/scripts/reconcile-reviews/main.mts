import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import type { LedgerKey } from '@tooling/monorepo/model/github/reviews/ledger';
import { LedgerSyncOutcome, ReviewLedgers } from '@tooling/monorepo/model/github/reviews/ledger';
import { ReviewSnapshotSource } from '@tooling/monorepo/model/github/reviews/submission';

import type { ReconcileReviewsArguments, ReconcileReviewsEnvironment } from './types.mts';

import { originRepositoryOf } from '../../../pr-submitting-review/command-options.mts';

import { parseReconcileReviewsArguments } from './arguments.mts';
import { ExitStatus, MillisecondsPerHour } from './constants.mts';

const keysOf = (
  ledgers: ReviewLedgers,
  { limit, pullRequests, staleAfterHours }: ReconcileReviewsArguments,
  repository: Omit<LedgerKey, 'pullRequest'>,
): readonly LedgerKey[] => {
  if (pullRequests.length > 0) {
    return pullRequests.map(pullRequest => ({ ...repository, pullRequest }));
  }
  if (limit === null && staleAfterHours === null) {
    return ledgers.staleAt({ limit: Infinity, staleAfterMs: 0 });
  }
  return ledgers.staleAt({
    ...(limit === null ? {} : { limit }),
    ...(staleAfterHours === null ? {} : { staleAfterMs: staleAfterHours * MillisecondsPerHour }),
  });
};

/**
 * Runs the reconcile-reviews command and returns its exit status, which is a failure only where a
 * ledger's synchronization failed, the repository cannot be determined or the arguments are
 * invalid.
 */
export const main = (
  argv: readonly string[],
  { dependencies }: ReconcileReviewsEnvironment,
): ExitStatus | ReturnType<typeof exitStatusOf> => {
  const { data, error } = parseReconcileReviewsArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const githubRepository = data.repository ?? originRepositoryOf(dependencies.git);
  if (githubRepository === null) {
    stdout.error(
      'reconcile-reviews: the repository is not named by --repository or by the origin remote.',
    );
    return ExitStatus.Failed;
  }
  const repository = { owner: githubRepository.owner, repository: githubRepository.repository };
  const ledgers = ReviewLedgers.at(dependencies.ledger, repository);
  const results = ledgers.synchronize(
    keysOf(ledgers, data, repository),
    ReviewSnapshotSource.at({ git: dependencies.git, github: dependencies.github }),
  );
  stdout.write(JSON.stringify(results, null, 2));
  return results.some(result => result.outcome === LedgerSyncOutcome.Failed)
    ? ExitStatus.Failed
    : ExitStatus.Succeeded;
};
