import { resolve } from 'node:path';

import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { gitHubRepositoryOf } from '@tooling/github/pull-requests/references';
import type { Result } from '@tooling/lib/errors';
import { ResumeReviewCommandName } from '@tooling/monorepo/config/pull-requests/review-procedure-events';
import type { StoppedReviewCorrectness, StoppedReviewReaderLaunch } from '@tooling/monorepo/model';
import {
  StoppedReview,
  StoppedReviewCorrectnessKind,
  StoppedReviewReaderLaunchKind,
} from '@tooling/monorepo/model';

import type { LiveHeadOfOptions, ResumeReviewEnvironment } from './types.mts';

import { CorpusCoverageCommandName, NoCorpus } from '../../corpus-option.mts';

import { parseResumeReviewArguments } from './arguments.mts';
import { OwedReaderAgentId, ResumeReviewExitStatus } from './constants.mts';

const failed = (message: string): typeof ResumeReviewExitStatus.Failed => {
  stdout.error(`${ResumeReviewCommandName}: ${message}`);
  return ResumeReviewExitStatus.Failed;
};

const liveHeadOf = ({
  gitHub,
  originUrl,
  pullRequest,
}: LiveHeadOfOptions): Result<string, Error> => {
  const repository = originUrl === null ? null : gitHubRepositoryOf(originUrl);
  if (repository === null) {
    return { error: new Error('the origin remote does not name a GitHub repository.') };
  }
  const summary = gitHub.getPullRequestSummary({
    owner: repository.owner,
    pullRequest,
    repo: repository.repository,
  });
  if (summary.error !== undefined) {
    return { error: summary.error };
  }
  return { data: summary.data.headSha };
};

const promptTextOf = (launch: StoppedReviewReaderLaunch): string => {
  switch (launch.kind) {
    case StoppedReviewReaderLaunchKind.Never:
    case StoppedReviewReaderLaunchKind.Unrecorded:
      return 'no prompt was written, so write it as the skill writes a reader prompt';
    case StoppedReviewReaderLaunchKind.Prompted:
      return `prompt: ${launch.file}`;
  }
};

const correctnessLineOf = (correctness: StoppedReviewCorrectness): string => {
  switch (correctness.kind) {
    case StoppedReviewCorrectnessKind.Gone:
      return (
        `Correctness source: its saved text at ${correctness.path} is gone, so run the ` +
        'correctness source.'
      );
    case StoppedReviewCorrectnessKind.None:
      return 'Correctness source: no text was saved, so run the correctness source.';
    case StoppedReviewCorrectnessKind.Saved:
      return (
        `Correctness source: its text is saved at ${correctness.path}, so read it and do not ` +
        'run the source again.'
      );
  }
};

/**
 * Runs the resume command: reads the stopped-review record in the directory, checks the pull
 * request's live head against the head the review was pinned to, records the resumption in the
 * session's review procedure log, prints which readers reported and which are still owed, whether
 * the correctness source's text was saved and remains, was saved and is gone, or was never saved,
 * and the coverage call to run once the owed readers have reported, and returns the exit status.
 *
 * The coverage call carries the recorded agent id for each reader that reported, and the
 * {@link OwedReaderAgentId} placeholder for each owed reader.
 *
 * The command fails with nothing recorded where the environment carries no session, the record
 * belongs to another pull request, the live head cannot be read or the record refuses to resume at
 * it.
 */
export const main = (
  argv: readonly string[],
  { gitHub, logOf, now, originUrl, sessionId, workingDirectory }: ResumeReviewEnvironment,
): ResumeReviewExitStatus | ReturnType<typeof exitStatusOf> => {
  const parsed = parseResumeReviewArguments(argv);
  if (parsed.error !== undefined) {
    return exitStatusOf(parsed.error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  if (sessionId === undefined || sessionId === '') {
    return failed('CLAUDE_CODE_SESSION_ID is unset, so no resumption could be recorded.');
  }
  const directory = resolve(workingDirectory, parsed.data.directory);
  const stopped = StoppedReview.read(directory);
  if (stopped.error !== undefined) {
    return failed(stopped.error.message);
  }
  if (stopped.data.record.pullRequest !== parsed.data.pullRequest) {
    return failed(
      `${parsed.data.directory} holds the stopped review of pull request ` +
        `#${stopped.data.record.pullRequest}, not of pull request #${parsed.data.pullRequest}.`,
    );
  }
  const liveHead = liveHeadOf({ gitHub, originUrl, pullRequest: parsed.data.pullRequest });
  if (liveHead.error !== undefined) {
    return failed(
      `the head of pull request #${parsed.data.pullRequest} was not read: ` +
        liveHead.error.message,
    );
  }
  const resumption = stopped.data.resumptionAt(liveHead.data);
  if (resumption.error !== undefined) {
    return failed(resumption.error.message);
  }
  logOf(sessionId).recordResumed({
    hasDefects: resumption.data.correctness.kind === StoppedReviewCorrectnessKind.Saved,
    hasLeadReport: resumption.data.hasLeadReport,
    pullRequest: parsed.data.pullRequest,
    sessionIds: resumption.data.sessionIds,
    startedAt: now.toUTC().toISO(),
  });
  const corpora =
    stopped.data.record.corpora.length === 0 ? NoCorpus : stopped.data.record.corpora.join(',');
  stdout.write(
    [
      `Resumed the stopped review of pull request #${parsed.data.pullRequest} at head ` +
        `${liveHead.data}.`,
      '',
      'Readers that reported, not to be launched again:',
      ...resumption.data.reported.map(
        ({ agentId, file, name }) => `- ${name}=${agentId}, report: ${file}`,
      ),
      '',
      'Readers still owed:',
      ...resumption.data.owed.map(
        ({ agentType, launch, name }) => `- ${name} as a ${agentType}, ${promptTextOf(launch)}`,
      ),
      '',
      correctnessLineOf(resumption.data.correctness),
      '',
      'Once the owed readers have reported, run the coverage check over every reader:',
      `yarn ${CorpusCoverageCommandName} ${directory} ` +
        `--pull ${parsed.data.pullRequest} --corpus ${corpora} ` +
        [
          ...resumption.data.reported.map(({ agentId, name }) => `--reader ${name}=${agentId}`),
          ...resumption.data.owed.map(({ name }) => `--reader ${name}=${OwedReaderAgentId}`),
        ].join(' '),
      '',
    ].join('\n'),
  );
  return ResumeReviewExitStatus.Succeeded;
};
