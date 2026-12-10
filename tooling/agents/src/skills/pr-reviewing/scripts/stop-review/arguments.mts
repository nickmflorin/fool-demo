import {
  ArgumentsError,
  ArgumentsErrorKind,
  commaList,
  Command,
  InvalidArgumentError,
} from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import { ReviewStopCommandName } from '@tooling/monorepo/config/pull-requests/review-procedure-events';
import type { ReviewCorpusReaderName } from '@tooling/monorepo/model';
import { ReviewCorpusReaderNameSchema, StoppedReviewCause } from '@tooling/monorepo/model';

import type { StopReviewArguments } from './types.mts';

import { pullRequestOptionOf } from '../../../pr-submitting-review/command-options.mts';
import { corporaOf, CorpusKindList } from '../../corpus-option.mts';
import { collectedReaderOptions } from '../../reader-option.mts';

import { StopReviewHeadPattern } from './constants.mts';
import { StopReviewCauseSchema } from './schemas.mts';

const CauseList = Object.values(StoppedReviewCause).join(', ');

const causeOf = (value: string): StoppedReviewCause => {
  const cause = StopReviewCauseSchema.safeParse(value);
  if (!cause.success) {
    throw new InvalidArgumentError(`expected one of ${CauseList}.`);
  }
  return cause.data;
};

const headOf = (value: string): string => {
  if (!StopReviewHeadPattern.test(value)) {
    throw new InvalidArgumentError('expected the full 40-character commit sha.');
  }
  return value;
};

const readerNameOf = (name: string): ReviewCorpusReaderName => {
  const readerName = ReviewCorpusReaderNameSchema.safeParse(name);
  if (!readerName.success) {
    throw new InvalidArgumentError(`expected a comma-separated list of reader names, not ${name}.`);
  }
  return readerName.data;
};

const failedReadersOf = (
  value: string,
  previous?: readonly ReviewCorpusReaderName[],
): readonly ReviewCorpusReaderName[] => {
  if (previous !== undefined) {
    throw new InvalidArgumentError('It takes one comma-separated list, and is named once.');
  }
  const names = commaList(value);
  if (names.length === 0) {
    throw new InvalidArgumentError('It takes a comma-separated list, and it is empty.');
  }
  return [...new Set(names.map(readerNameOf))];
};

const StopReviewCommand = Command.named(ReviewStopCommandName)
  .argument('<directory>', 'the directory the review wrote its chunk files and plans to')
  .requiredOption('--pull <number>', 'the pull request whose review stopped', pullRequestOptionOf)
  .requiredOption('--head <sha>', 'the full sha of the head the review was pinned to', headOf)
  .requiredOption('--cause <cause>', `why the review stopped (${CauseList})`, causeOf)
  .option(
    '--corpus <list>',
    `the corpora written as chunk files, comma-separated (${CorpusKindList}); omitted where none`,
    corporaOf,
  )
  .option(
    '--reader <name=agentId>',
    'a reader name and the agent that read under it; repeatable',
    collectedReaderOptions,
  )
  .option(
    '--failed <names>',
    'the readers whose report was bad, comma-separated; each is owed as having no report',
    failedReadersOf,
  )
  .option(
    '--correctness <path>',
    "the file holding the correctness source's returned text, where it returned",
  );

/**
 * Parses the stop command's arguments, returning commander's error in place of throwing, a help
 * request included, and refusing a command line that names neither a `--corpus` nor a `--reader`.
 */
export const parseStopReviewArguments = (
  argv: readonly string[],
): Result<StopReviewArguments, ArgumentsError> => {
  const { data, error } = StopReviewCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  if ((data.options.corpus ?? []).length === 0 && data.options.reader === undefined) {
    return {
      error: new ArgumentsError({
        detail: 'name at least one --corpus or --reader the stopped review holds.',
        kind: ArgumentsErrorKind.Invalid,
      }),
    };
  }
  return {
    data: {
      cause: data.options.cause,
      corpora: data.options.corpus ?? [],
      correctness: data.options.correctness,
      directory: data.positionals[0],
      failed: data.options.failed ?? [],
      head: data.options.head,
      pullRequest: data.options.pull,
      readers: data.options.reader ?? [],
    },
  };
};
