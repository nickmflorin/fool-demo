/**
 * Resumes a pull request's stopped review: reads the stopped-review record, checks the pull
 * request's live head against the head the review was pinned to, records the resumption in the
 * session's review procedure log, and prints which readers reported, which are still owed and the
 * coverage call to run once they have.
 *
 * Arguments:
 * - `<directory>`: the directory the stopped review wrote its record and plan files to.
 * - `--pull <number>`: the pull request whose stopped review is resumed.
 *
 * @example
 * yarn workspace @tooling/agents pr-reviewing:resume-review "$PWD/review-corpus" --pull 1234
 */
import { DateTime } from 'luxon';
import { invocationDir } from '@larder/node-lib/cli';
import { workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient, GitHubClient } from '@tooling/github/client';

import { reviewProcedureLogOf } from '../../review-procedure-log.mts';

import { main } from './main.mts';

const CheckoutRoot = workTreeRootOf(process.cwd());

process.exitCode = main(process.argv.slice(2), {
  gitHub: GitHubClient.at({ cwd: CheckoutRoot }),
  logOf: reviewProcedureLogOf,
  now: DateTime.now(),
  originUrl: GitClient.at({ cwd: CheckoutRoot }).getOriginUrl(),
  sessionId: process.env.CLAUDE_CODE_SESSION_ID,
  workingDirectory: invocationDir(process.env, process.cwd()),
});
