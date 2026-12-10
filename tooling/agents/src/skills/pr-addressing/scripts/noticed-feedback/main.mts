import { Command, exitStatusOf, InvalidArgumentError } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { gitHubRepositoryOf } from '@tooling/github/pull-requests/references';
import { positiveIntegerOf } from '@tooling/lib/integers';
import { NoticedFeedback } from '@tooling/monorepo/model';

import type { NoticedFeedbackEnvironment } from './types.mts';

const pullRequestNumberOf = (value: string): number => {
  const number = positiveIntegerOf(value);
  if (number === null) {
    throw new InvalidArgumentError('it is a positive integer');
  }
  return number;
};

const NoticedFeedbackCommand = Command.named('noticed-feedback')
  .argument(
    '<number>',
    'the pull request whose unanswered feedback is grouped',
    pullRequestNumberOf,
  )
  .option('--json', 'prints the groups as one JSON document');

/**
 * Runs the noticed-feedback command over its arguments.
 *
 * @returns {number} The exit status.
 */
export const main = (
  argv: readonly string[],
  { git, github, readLedger, settings }: NoticedFeedbackEnvironment,
): number => {
  const { data, error } = NoticedFeedbackCommand.parseArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const originUrl = git.getOriginUrl();
  const repository = originUrl === null ? null : gitHubRepositoryOf(originUrl);
  if (repository === null) {
    stdout.error('noticed-feedback: the origin remote does not name a GitHub repository.');
    return 1;
  }
  const { failure, noticed } = NoticedFeedback.read({
    coordinates: {
      owner: repository.owner,
      pullRequest: data.positionals[0],
      repo: repository.repository,
    },
    policies: settings.feedbackPolicies,
    readLedger,
    source: github,
  });
  if (failure !== null) {
    stdout.error(`noticed-feedback: ${failure.message} Reading without the ledger.`);
  }
  if (noticed.error !== undefined) {
    stdout.error(`noticed-feedback: ${noticed.error.message}`);
    return 1;
  }
  if (data.options.json === true) {
    stdout.write(`${JSON.stringify(noticed.data.json, null, 2)}\n`);
    return 0;
  }
  stdout.write(noticed.data.lines.map(line => `${line}\n`).join(''));
  return 0;
};
