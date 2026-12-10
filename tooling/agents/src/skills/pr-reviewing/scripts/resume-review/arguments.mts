import type { ArgumentsError } from '@larder/node-lib/cli';
import { Command } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import { ResumeReviewCommandName } from '@tooling/monorepo/config/pull-requests/review-procedure-events';

import type { ResumeReviewArguments } from './types.mts';

import { pullRequestOptionOf } from '../../../pr-submitting-review/command-options.mts';

const ResumeReviewCommand = Command.named(ResumeReviewCommandName)
  .argument('<directory>', 'the directory the stopped review wrote its record and plan files to')
  .requiredOption(
    '--pull <number>',
    'the pull request whose stopped review is resumed',
    pullRequestOptionOf,
  );

/**
 * Parses the resume command's arguments, returning commander's error in place of throwing, a help
 * request included.
 */
export const parseResumeReviewArguments = (
  argv: readonly string[],
): Result<ResumeReviewArguments, ArgumentsError> => {
  const { data, error } = ResumeReviewCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  return { data: { directory: data.positionals[0], pullRequest: data.options.pull } };
};
