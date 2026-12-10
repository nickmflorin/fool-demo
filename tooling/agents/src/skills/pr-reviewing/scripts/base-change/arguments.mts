import {
  ArgumentsError,
  ArgumentsErrorKind,
  Command,
  InvalidArgumentError,
} from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';

import type { BaseChangeArguments } from './types.mts';

import { BaseChangeCommandName, ReaderCount } from './constants.mts';

const readerCountOf = (value: string): number => {
  if (!ReaderCount.test(value)) {
    throw new InvalidArgumentError(`expected a whole number of readers, got "${value}"`);
  }
  return Number(value);
};

const BaseChangeCommand = Command.named(BaseChangeCommandName)
  .requiredOption('--pinned-head <sha>', 'the head the review pinned when it started')
  .requiredOption('--pinned-base <sha>', 'the merge base the review pinned when it started')
  .requiredOption('--pinned-base-tip <sha>', 'the tip of the base branch when the review pinned')
  .requiredOption('--head <sha>', "the pull request's head now")
  .requiredOption('--base <ref>', "the tip of the pull request's base branch now")
  .requiredOption('--files <path>', 'the file listing the paths the review covers, one per line')
  .requiredOption('--launched <count>', 'the readers the review has launched', readerCountOf)
  .requiredOption('--reported <count>', 'the launched readers that have reported', readerCountOf)
  .option('--json', 'print the decision as JSON');

/**
 * Parses the base-change command line into the pinned and current state of a running review.
 */
export const parseBaseChangeArguments = (
  argv: readonly string[],
): Result<BaseChangeArguments, ArgumentsError> => {
  const { data, error } = BaseChangeCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  if (data.options.reported > data.options.launched) {
    return {
      error: new ArgumentsError({
        detail:
          `--reported (${data.options.reported}) cannot exceed ` +
          `--launched (${data.options.launched}), since only a launched reader can report`,
        kind: ArgumentsErrorKind.Invalid,
      }),
    };
  }
  return {
    data: {
      base: data.options.base,
      filesPath: data.options.files,
      head: data.options.head,
      json: data.options.json === true,
      launched: data.options.launched,
      pinnedBase: data.options.pinnedBase,
      pinnedBaseTip: data.options.pinnedBaseTip,
      pinnedHead: data.options.pinnedHead,
      reported: data.options.reported,
    },
  };
};
