import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import {
  ReviewStopCommandName,
  ReviewStopNoticePostCommand,
} from '@tooling/monorepo/config/pull-requests/review-procedure-events';
import {
  HandoffStore,
  ReviewCorpusCoverage,
  StoppedReview,
  StoppedReviewNoticeFileName,
} from '@tooling/monorepo/model';

import type { StopReviewEnvironment } from './types.mts';

import { parseStopReviewArguments } from './arguments.mts';
import { StopReviewExitStatus } from './constants.mts';

const failed = (message: string): typeof StopReviewExitStatus.Failed => {
  stdout.error(`${ReviewStopCommandName}: ${message}`);
  return StopReviewExitStatus.Failed;
};

/**
 * Runs the stop command: writes the stopped-review record, its notice, the reader files and a
 * handoff for a review whose reader could not be recovered, records the stop in the session's
 * review procedure log, prints what was written and the `pr-feedback comment` call that posts the
 * notice, and returns the exit status.
 *
 * The readers' coverage and prompts come from the transcripts of every session the log names. The
 * command fails with nothing written where the environment carries no session or the named
 * correctness text does not exist. Where the handoff cannot be placed, the stop stays recorded,
 * and the command still prints the files it wrote and the call that posts the notice before it
 * reports the error and fails.
 */
export const main = (
  argv: readonly string[],
  {
    branch,
    checkoutRoot,
    logOf,
    now,
    primaryCheckoutRoot,
    projectsDirectory,
    sessionId,
    workingDirectory,
    worktree,
  }: StopReviewEnvironment,
): ReturnType<typeof exitStatusOf> | StopReviewExitStatus => {
  const parsed = parseStopReviewArguments(argv);
  if (parsed.error !== undefined) {
    return exitStatusOf(parsed.error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  if (sessionId === undefined || sessionId === '') {
    return failed(
      'CLAUDE_CODE_SESSION_ID is unset, so no stop was recorded and nothing was written.',
    );
  }
  const directory = resolve(workingDirectory, parsed.data.directory);
  const correctnessFile =
    parsed.data.correctness === undefined
      ? null
      : resolve(workingDirectory, parsed.data.correctness);
  if (correctnessFile !== null && !existsSync(correctnessFile)) {
    return failed(
      `the correctness text ${correctnessFile} does not exist, so nothing was written.`,
    );
  }
  const log = logOf(sessionId);
  const coverage = ReviewCorpusCoverage.read({
    checkoutRoot,
    corpora: parsed.data.corpora,
    directory,
    projectsDirectory,
    pullRequest: parsed.data.pullRequest,
    readers: parsed.data.readers,
    sessionIds: log.readerSessionIds,
  });
  if (coverage.error !== undefined) {
    return failed(coverage.error.message);
  }
  const stopped = StoppedReview.of({
    cause: parsed.data.cause,
    corpora: parsed.data.corpora,
    correctnessFile,
    directory,
    failedReaders: parsed.data.failed,
    head: parsed.data.head,
    pullRequest: parsed.data.pullRequest,
    readers: coverage.data.readers,
    sessionIds: log.readerSessionIds,
    stoppedAt: now.toUTC().toISO(),
  });
  if (stopped.error !== undefined) {
    return failed(stopped.error.message);
  }
  const written = stopped.data.write();
  if (written.error !== undefined) {
    return failed(written.error.message);
  }
  log.recordStopped({ cause: parsed.data.cause, pullRequest: parsed.data.pullRequest });
  const date = now.toISODate();
  const placed = HandoffStore.at(primaryCheckoutRoot).add({
    date,
    handoff: stopped.data.handoffFor({ branch, created: date, root: checkoutRoot, worktree }),
  });
  const writtenLines = written.data.map(path => `- ${path}`);
  const noticeLines = [
    'Post the notice with:',
    `${ReviewStopNoticePostCommand} --pull-request ${parsed.data.pullRequest} ` +
      `--body-file ${join(directory, StoppedReviewNoticeFileName)}`,
    '',
  ];
  if (placed.error !== undefined) {
    stdout.write(['Written:', ...writtenLines, '', ...noticeLines].join('\n'));
    return failed(placed.error.message);
  }
  stdout.write(
    [
      `Stopped the review of pull request #${parsed.data.pullRequest}, with ` +
        `${stopped.data.owed.length} reader(s) owed and ${stopped.data.reported.length} reported.`,
      '',
      'Written:',
      ...writtenLines,
      `- ${placed.data.path} (handoff ${placed.data.slug})`,
      '',
      ...noticeLines,
    ].join('\n'),
  );
  return StopReviewExitStatus.Succeeded;
};
