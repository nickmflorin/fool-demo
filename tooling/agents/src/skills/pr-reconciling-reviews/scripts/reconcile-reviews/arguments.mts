import {
  ArgumentsError,
  ArgumentsErrorKind,
  Command,
  InvalidArgumentError,
} from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';

import type { ReconcileReviewsArguments } from './types.mts';

import {
  pullRequestOptionOf,
  repositoryOptionOf,
} from '../../../pr-submitting-review/command-options.mts';

const collectedPullRequests = (value: string, previous?: readonly number[]): number[] => [
  ...new Set([...(previous ?? []), pullRequestOptionOf(value)]),
];

const hoursOptionOf = (value: string): number => {
  const hours = Number(value);
  if (!Number.isFinite(hours) || hours <= 0) {
    throw new InvalidArgumentError('expected a positive number of hours.');
  }
  return hours;
};

const ReconcileReviewsCommand = Command.named('reconcile-reviews')
  .option(
    '--pull-request <number>',
    'a pull request whose ledger is reconciled, given once for each pull request',
    collectedPullRequests,
  )
  .option('--repository <owner/name>', 'the repository, else read from origin', repositoryOptionOf)
  .option(
    '--stale-after <hours>',
    'reconcile the ledgers not reconciled for this many hours, in place of the default',
    hoursOptionOf,
  )
  .option(
    '--limit <n>',
    'reconcile at most this many of the stalest ledgers, in place of the default',
    pullRequestOptionOf,
  );

const invalid = (detail: string): Result<never, ArgumentsError> => ({
  error: new ArgumentsError({ detail, kind: ArgumentsErrorKind.Invalid }),
});

/**
 * Parses the reconcile-reviews command line, and refuses `--pull-request` given beside
 * `--stale-after` or `--limit`.
 */
export const parseReconcileReviewsArguments = (
  argv: readonly string[],
): Result<ReconcileReviewsArguments, ArgumentsError> => {
  const parsed = ReconcileReviewsCommand.parseArguments(argv);
  if (parsed.error !== undefined) {
    return { error: parsed.error };
  }
  const pullRequests = parsed.data.options.pullRequest ?? [];
  if (
    pullRequests.length > 0 &&
    (parsed.data.options.staleAfter !== undefined || parsed.data.options.limit !== undefined)
  ) {
    return invalid('--stale-after and --limit cannot be given beside --pull-request.');
  }
  return {
    data: {
      limit: parsed.data.options.limit ?? null,
      pullRequests,
      repository: parsed.data.options.repository ?? null,
      staleAfterHours: parsed.data.options.staleAfter ?? null,
    },
  };
};
