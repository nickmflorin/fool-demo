import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { DuplicatePosts, DuplicateRepair } from '@tooling/monorepo/model';
import { ledgerKeyOf, ReviewLedger } from '@tooling/monorepo/model/github/reviews/ledger';

import type { RepairDuplicatesEnvironment } from './types.mts';

import { originRepositoryOf } from '../../command-options.mts';

import { parseRepairDuplicatesArguments } from './arguments.mts';
import { dryRunLinesOf, reportLinesOf } from './report.mts';

/**
 * Repairs the duplicate posts on a pull request and returns the command's exit status.
 *
 * The status is 1 where a read, a repair or a rewrite failed, and a usage error is the status the
 * argument parser sets. A finding the repair could only report leaves the status at 0.
 *
 * With `--dry-run` the command prints what it would do, makes no write and returns 0.
 */
export const main = (
  argv: readonly string[],
  { checkoutRoot, commentRoute, git, github, reviewRoute }: RepairDuplicatesEnvironment,
): number => {
  const { data, error } = parseRepairDuplicatesArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const repository = data.repository ?? originRepositoryOf(git);
  if (repository === null) {
    stdout.error(
      'repair-duplicates: the repository is not named by --repository or by the origin remote.',
    );
    return 1;
  }
  const request = {
    owner: repository.owner,
    pullRequest: data.pullRequest,
    repo: repository.repository,
  };
  const state = github.getReviewState(request);
  if (state.error !== undefined) {
    stdout.error(`repair-duplicates: ${state.error.message}`);
    return 1;
  }
  const feedback = github.getPullRequestFeedback({
    ...request,
    participants: { author: state.data.author, viewer: state.data.viewer },
  });
  if (feedback.error !== undefined) {
    stdout.error(`repair-duplicates: ${feedback.error.message}`);
    return 1;
  }
  const ledger = ReviewLedger.readFor({ checkoutRoot, key: ledgerKeyOf(request) });
  if (ledger.error !== undefined) {
    stdout.error(`repair-duplicates: ${ledger.error.message}`);
    return 1;
  }
  const { findings } = DuplicatePosts.of({
    conversationComments: feedback.data.comments,
    ledger: ledger.data,
    reviews: state.data.reviews,
    threads: state.data.threads,
    viewer: state.data.viewer,
  });
  if (data.isDryRun) {
    for (const line of dryRunLinesOf(findings)) {
      stdout.write(line);
    }
    return 0;
  }
  const report = DuplicateRepair.of({ commentRoute, reviewRoute }).repair({ ...request, findings });
  for (const line of reportLinesOf({ findings, report })) {
    stdout.write(line);
  }
  if (
    report.bodyEdits.some(outcome => outcome.result.error !== undefined) ||
    report.deletions.some(outcome => outcome.result.error !== undefined) ||
    report.reviewRewrites.some(outcome => outcome.result.error !== undefined) ||
    report.commentRewrites.some(outcome => outcome.result.error !== undefined)
  ) {
    return 1;
  }
  return 0;
};
