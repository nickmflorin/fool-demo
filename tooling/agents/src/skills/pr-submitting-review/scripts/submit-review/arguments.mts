import {
  ArgumentsError,
  ArgumentsErrorKind,
  Command,
  InvalidArgumentError,
} from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import { PostMode, ReviewEvent, RoundMode } from '@tooling/monorepo/model/github/reviews/ledger';

import type { SubmitReviewArguments } from './types.mts';

import { pullRequestOptionOf, repositoryOptionOf } from '../../command-options.mts';

import { StdinPath } from './constants.mts';

const choiceOf =
  <Member extends string>(members: readonly Member[]) =>
  (value: string): Member => {
    const member = members.find(candidate => candidate === value);
    if (member === undefined) {
      throw new InvalidArgumentError(`expected one of ${members.join(', ')}.`);
    }
    return member;
  };

const SubmitReviewCommand = Command.named('submit-review')
  .requiredOption(
    '--pull-request <number>',
    'the pull request whose review is submitted',
    pullRequestOptionOf,
  )
  .requiredOption(
    '--mode <mode>',
    'the kind of review the round runs: draft, peer or self',
    choiceOf(Object.values(RoundMode)),
  )
  .requiredOption(
    '--selection-file <path>',
    'a JSON file holding the provenance of the rules the round reviewed against, or - for stdin; ' +
      'write-review-selection --none writes the file of a review whose rules check was off',
  )
  .option(
    '--items-file <path>',
    'a JSON file holding the feedback items of the round, or - for stdin',
  )
  .option(
    '--post <mode>',
    'how the review reaches GitHub: submit, pending or none',
    choiceOf(Object.values(PostMode)),
  )
  .option(
    '--event <event>',
    'the event a submitted review carries: APPROVE, REQUEST_CHANGES or COMMENT',
    choiceOf(Object.values(ReviewEvent)),
  )
  .option('--repository <owner/name>', 'the repository, else read from origin', repositoryOptionOf)
  .option('--force', 'submit past a review the state would otherwise hold')
  .option(
    '--confirmed-absent',
    'confirm that an earlier post, of unknown outcome or a pending review recorded as posted, ' +
      'is not on GitHub',
  )
  .option(
    '--confirmed-event <event>',
    'the event the developer confirmed for a submitted review, over the one the plan derives: ' +
      'APPROVE, REQUEST_CHANGES or COMMENT',
    choiceOf(Object.values(ReviewEvent)),
  );

const invalid = (detail: string): Result<never, ArgumentsError> => ({
  error: new ArgumentsError({ detail, kind: ArgumentsErrorKind.Invalid }),
});

/**
 * Parses the submit-review command line, refusing `--event` beside `--confirmed-event`, either of
 * them beside an explicit `--post none` or `--post pending`, and both input files on stdin.
 *
 * GitHub ignores a review's event unless the review is submitted.
 */
export const parseSubmitReviewArguments = (
  argv: readonly string[],
): Result<SubmitReviewArguments, ArgumentsError> => {
  const parsed = SubmitReviewCommand.parseArguments(argv);
  if (parsed.error !== undefined) {
    return { error: parsed.error };
  }
  if (parsed.data.options.event !== undefined && parsed.data.options.confirmedEvent !== undefined) {
    return invalid('--event and --confirmed-event cannot both be given.');
  }
  const namedEvent = parsed.data.options.event ?? parsed.data.options.confirmedEvent;
  if (namedEvent !== undefined && parsed.data.options.post !== undefined) {
    const eventFlag =
      parsed.data.options.confirmedEvent === undefined ? '--event' : '--confirmed-event';
    switch (parsed.data.options.post) {
      case PostMode.None:
      case PostMode.Pending:
        return invalid(`${eventFlag} applies only to a review that is submitted.`);
      case PostMode.Submit:
        break;
    }
  }
  if (
    parsed.data.options.itemsFile === StdinPath &&
    parsed.data.options.selectionFile === StdinPath
  ) {
    return invalid('--items-file and --selection-file cannot both read stdin.');
  }
  return {
    data: {
      confirmedAbsent: parsed.data.options.confirmedAbsent === true,
      confirmedEvent: parsed.data.options.confirmedEvent ?? null,
      event: parsed.data.options.event ?? null,
      force: parsed.data.options.force === true,
      itemsFile: parsed.data.options.itemsFile ?? null,
      mode: parsed.data.options.mode,
      post: parsed.data.options.post ?? null,
      pullRequest: parsed.data.options.pullRequest,
      repository: parsed.data.options.repository ?? null,
      selectionFile: parsed.data.options.selectionFile,
    },
  };
};
