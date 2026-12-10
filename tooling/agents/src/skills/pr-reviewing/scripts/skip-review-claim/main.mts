import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';

import type { SkipReviewClaimEnvironment } from './types.mts';

import { parseSkipReviewClaimArguments } from './arguments.mts';

/**
 * Runs the skip-review-claim command over its arguments and returns the exit status.
 *
 * The status is 2 for invalid arguments, 1 where the session is unknown and nothing is recorded,
 * and 0 otherwise. A skip in a session with no review in progress opens one.
 */
export const main = (
  argv: readonly string[],
  environment: SkipReviewClaimEnvironment,
): 0 | 1 | 2 => {
  const parsed = parseSkipReviewClaimArguments(argv);
  if (parsed.error !== undefined) {
    return exitStatusOf(parsed.error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  if (!environment.recordClaimSkipped(parsed.data)) {
    stdout.error('The session is unknown, so nothing was recorded.');
    return 1;
  }
  stdout.write(`claim-skipped ${parsed.data.pullRequest} ${parsed.data.reason}`);
  return 0;
};
