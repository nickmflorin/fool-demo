import { ArgumentsError, ArgumentsErrorKind } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';

import type { RebaseConflictsArguments, RebaseConflictsFlags } from './types.mts';

import {
  RebaseConflictsCommand,
  RebaseConflictsCommandLine,
  RebaseConflictsCommands,
} from './constants.mts';

const isRebaseConflictsCommand = (value: string | undefined): value is RebaseConflictsCommand =>
  RebaseConflictsCommands.includes(value as RebaseConflictsCommand);

const invalid = (detail: string): Result<never, ArgumentsError> => ({
  error: new ArgumentsError({ detail, kind: ArgumentsErrorKind.Invalid }),
});

const carriesRebaseRange = (flags: RebaseConflictsFlags): boolean =>
  flags.newBase !== undefined || flags.oldHead !== undefined;

const carriesTrialMergeRange = (flags: RebaseConflictsFlags): boolean =>
  flags.base !== undefined || flags.head !== undefined;

const droppedArgumentsOf = (
  flags: RebaseConflictsFlags,
): Result<RebaseConflictsArguments, ArgumentsError> => {
  if (carriesTrialMergeRange(flags)) {
    return invalid(`${RebaseConflictsCommand.Dropped} takes no --base or --head`);
  }
  if (flags.oldBase !== undefined) {
    return invalid(`${RebaseConflictsCommand.Dropped} takes no --old-base`);
  }
  if (flags.newBase === undefined || flags.oldHead === undefined) {
    return invalid(`${RebaseConflictsCommand.Dropped} requires --old-head and --new-base`);
  }
  return {
    data: {
      command: RebaseConflictsCommand.Dropped,
      json: flags.json === true,
      newBase: flags.newBase,
      oldHead: flags.oldHead,
    },
  };
};

const predictArgumentsOf = (
  flags: RebaseConflictsFlags,
): Result<RebaseConflictsArguments, ArgumentsError> => {
  if (carriesRebaseRange(flags)) {
    return invalid(`${RebaseConflictsCommand.Predict} takes no --old-head or --new-base`);
  }
  if (flags.base === undefined || flags.head === undefined) {
    return invalid('predict requires --base and --head');
  }
  return {
    data: {
      base: flags.base,
      command: RebaseConflictsCommand.Predict,
      head: flags.head,
      json: flags.json === true,
      oldBase: flags.oldBase,
    },
  };
};

const workingTreeArgumentsOf = (
  command: typeof RebaseConflictsCommand.Report | typeof RebaseConflictsCommand.Resolve,
  flags: RebaseConflictsFlags,
): Result<RebaseConflictsArguments, ArgumentsError> => {
  if (carriesTrialMergeRange(flags)) {
    return invalid(`${command} takes no --base or --head`);
  }
  if (flags.oldBase !== undefined) {
    return invalid(`${command} takes no --old-base`);
  }
  if (carriesRebaseRange(flags)) {
    return invalid(`${command} takes no --old-head or --new-base`);
  }
  return { data: { command, json: flags.json === true } };
};

/**
 * Parses the rebase-conflicts command line into a subcommand and its flags, or an
 * {@link ArgumentsError} where it asks for help, is malformed or passes a flag its subcommand does
 * not take.
 */
export const parseRebaseConflictsArguments = (
  argv: readonly string[],
): Result<RebaseConflictsArguments, ArgumentsError> => {
  const { data, error } = RebaseConflictsCommandLine.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  const command = data.positionals.at(0);
  if (!isRebaseConflictsCommand(command)) {
    return invalid(`expected a subcommand, one of ${RebaseConflictsCommands.join(', ')}`);
  }
  switch (command) {
    case RebaseConflictsCommand.Dropped:
      return droppedArgumentsOf(data.options);
    case RebaseConflictsCommand.Predict:
      return predictArgumentsOf(data.options);
    case RebaseConflictsCommand.Report:
    case RebaseConflictsCommand.Resolve:
      return workingTreeArgumentsOf(command, data.options);
  }
};
