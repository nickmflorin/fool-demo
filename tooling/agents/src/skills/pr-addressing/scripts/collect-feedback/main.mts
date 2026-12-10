import { Command, exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { gitHubRepositoryOf } from '@tooling/github/pull-requests/references';
import { readLedgeredFeedback } from '@tooling/monorepo/model';

import type { CollectFeedbackEnvironment } from './types.mts';

const PositiveIntegerPattern = /^[1-9]\d*$/;

const CollectFeedbackCommand = Command.named('collect-feedback').option(
  '--pull-request <number>',
  'the pull request whose review feedback is collected',
);

/**
 * Prints a pull request's review feedback as one JSON document, with its unattributed pending
 * comments and the ledger's availability, and returns the process's exit status.
 *
 * A ledger that cannot be read is noted on stderr and the collection continues with its
 * availability reported as unreadable.
 */
export const main = (
  argv: readonly string[],
  { git, github, readLedger }: CollectFeedbackEnvironment,
): number => {
  const { data, error } = CollectFeedbackCommand.parseArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const argument = data.options.pullRequest;
  if (argument === undefined || !PositiveIntegerPattern.test(argument)) {
    stdout.error('usage: collect-feedback/exec.mts --pull-request <number>');
    return 2;
  }
  const pullRequest = Number(argument);
  const originUrl = git.getOriginUrl();
  const repository = originUrl === null ? null : gitHubRepositoryOf(originUrl);
  if (repository === null) {
    stdout.error('collect-feedback: the origin remote does not name a GitHub repository.');
    return 1;
  }
  const { failure, ledger, reading } = readLedgeredFeedback({
    coordinates: { owner: repository.owner, pullRequest, repo: repository.repository },
    readLedger,
    source: github,
  });
  if (failure !== null) {
    stdout.error(`collect-feedback: ${failure.message} Collecting without the ledger.`);
  }
  if (reading.error !== undefined) {
    stdout.error(`collect-feedback: ${reading.error.message}`);
    return 1;
  }
  stdout.write(
    `${JSON.stringify(
      {
        author: reading.data.author,
        awaitingReplyIds: reading.data.inventory.awaitingReply.map(({ id }) => id),
        items: reading.data.inventory.items,
        ledger: {
          availability: ledger.availability,
          quarantinedPath: ledger.quarantinedPath,
        },
        notes: reading.data.inventory.notes,
        pullRequest,
        skipped: reading.data.inventory.skipped,
        unanswered: reading.data.inventory.unanswered.lines,
        unansweredIds: reading.data.inventory.unanswered.ids,
        unattributed: reading.data.inventory.unattributed,
        viewer: reading.data.viewer,
      },
      null,
      2,
    )}\n`,
  );
  return 0;
};
