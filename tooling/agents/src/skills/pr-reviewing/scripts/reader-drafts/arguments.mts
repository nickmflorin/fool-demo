import {
  ArgumentsError,
  ArgumentsErrorKind,
  collectedValues,
  Command,
} from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';

import type { ReaderDraftsArguments } from './types.mts';

import { pullRequestOptionOf } from '../../../pr-submitting-review/command-options.mts';
import { collectedReaderOptions } from '../../reader-option.mts';

import { ReaderDraftsCommandName } from './constants.mts';

const ReaderDraftsCommand = Command.named(ReaderDraftsCommandName)
  .requiredOption(
    '--pull-request <number>',
    'the pull request whose readers drafted the feedback',
    pullRequestOptionOf,
  )
  .requiredOption('--out <dir>', 'the directory the drafts of each part are written to')
  .option(
    '--reader <name=agentId>',
    'a reader name and the agent whose drafts are read under it; repeatable',
    collectedReaderOptions,
  )
  .option(
    '--triager <agentId>',
    'a feedback-triager whose drafts are read as the correctness set; repeatable',
    collectedValues,
  );

/**
 * Parses the reader-drafts command line into the pull request, the output directory and the agent
 * ids of the readers and the triagers it names.
 */
export const parseReaderDraftsArguments = (
  argv: readonly string[],
): Result<ReaderDraftsArguments, ArgumentsError> => {
  const { data, error } = ReaderDraftsCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  if (data.options.reader === undefined && data.options.triager === undefined) {
    return {
      error: new ArgumentsError({
        detail: 'name at least one --reader or --triager whose drafts are read.',
        kind: ArgumentsErrorKind.Invalid,
      }),
    };
  }
  return {
    data: {
      out: data.options.out,
      pullRequest: data.options.pullRequest,
      readers: data.options.reader?.map(reader => reader.agentId) ?? [],
      triagers: data.options.triager ?? [],
    },
  };
};
