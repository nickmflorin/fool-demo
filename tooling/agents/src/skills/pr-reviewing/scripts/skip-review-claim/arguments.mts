import type { ArgumentsError } from '@larder/node-lib/cli';
import { Command, InvalidArgumentError } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import { ReviewClaimSkipReason } from '@tooling/monorepo/config/pull-requests/review-procedure-events';

import type { SkipReviewClaimArguments } from './types.mts';

import { PullRequestPattern } from './constants.mts';

const pullRequestOf = (value: string): number => {
  if (!PullRequestPattern.test(value)) {
    throw new InvalidArgumentError('The pull request must be a positive integer.');
  }
  return Number(value);
};

const reasonOf = (value: string): ReviewClaimSkipReason => {
  const reason = Object.values(ReviewClaimSkipReason).find(accepted => accepted === value);
  if (reason === undefined) {
    throw new InvalidArgumentError(
      `The reason must be one of: ${Object.values(ReviewClaimSkipReason).join(', ')}.`,
    );
  }
  return reason;
};

const SkipReviewClaimCommandLine = Command.named('review-claim:skip')
  .requiredOption(
    '--pull-request <number>',
    'the pull request whose review claim was skipped',
    pullRequestOf,
  )
  .requiredOption('--reason <reason>', 'why the review claim was skipped', reasonOf);

/**
 * Parses the `review-claim:skip` command line into the pull request and the skip reason it names.
 */
export const parseSkipReviewClaimArguments = (
  argv: readonly string[],
): Result<SkipReviewClaimArguments, ArgumentsError> => {
  const { data, error } = SkipReviewClaimCommandLine.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  return { data: data.options };
};
