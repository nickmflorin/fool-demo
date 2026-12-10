import { isAbsolute } from 'node:path';

import {
  ArgumentsError,
  ArgumentsErrorKind,
  collectedValues,
  Command,
  exitStatusOf,
  InvalidArgumentError,
} from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import type { Result } from '@tooling/lib/errors';
import { PlanTickedScope } from '@tooling/monorepo/config/plans';

import type { SyncingPlansRunMode } from './constants.mts';
import type { SyncingPlansArguments } from './types.mts';

import { SyncingPlansMode, SyncingPlansRunModes } from './constants.mts';

const memberParserOf =
  <Member extends string>(members: readonly Member[]) =>
  (value: string): Member => {
    const member = members.find(candidate => candidate === value);
    if (member === undefined) {
      throw new InvalidArgumentError(`it is one of ${members.join(', ')}`);
    }
    return member;
  };

const SyncingPlansCommand = Command.named('docs-syncing-plan')
  .argument('<mode>', 'what to do with the plan', memberParserOf(Object.values(SyncingPlansMode)))
  .argument('<plan>', 'the repository path of a plan folder or file')
  .option('--run <dir>', 'the absolute directory outside the checkout that holds the run')
  .option('--base <ref>', 'the ref the plan and the code are judged at')
  .option('--full', 'judge every unticked item against the code, and refute each proposed tick')
  .option('--page <phase or page>', 'narrow to a phase number or a page', collectedValues)
  .option(
    '--ticked <suspect|all|none>',
    'which ticked items are judged',
    memberParserOf(Object.values(PlanTickedScope)),
  );

const isRunMode = (mode: SyncingPlansMode): mode is SyncingPlansRunMode =>
  SyncingPlansRunModes.includes(mode as SyncingPlansRunMode);

/**
 * Prints a refused command line, or the help it asked for, and returns the exit status.
 */
export const refusedArgumentsStatusOf = (error: ArgumentsError): 0 | 2 =>
  exitStatusOf(error, {
    error: text => stdout.error(text),
    out: text => stdout.write(text),
  });

/**
 * Parses the docs-syncing-plan command line into its mode's arguments, refusing a run mode given no
 * absolute `--run` directory.
 */
export const parseSyncingPlansArguments = (
  argv: readonly string[],
): Result<SyncingPlansArguments, ArgumentsError> => {
  const { data, error } = SyncingPlansCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  const shared = {
    base: data.options.base,
    isFullDepth: data.options.full === true,
    pageFilters: data.options.page,
    plan: data.positionals[1],
    tickedScope: data.options.ticked,
  };
  if (!isRunMode(data.positionals[0])) {
    return { data: { ...shared, mode: data.positionals[0] } };
  }
  if (data.options.run === undefined || !isAbsolute(data.options.run)) {
    return {
      error: new ArgumentsError({
        detail: `${data.positionals[0]} needs --run with an absolute directory`,
        kind: ArgumentsErrorKind.Invalid,
      }),
    };
  }
  return { data: { ...shared, mode: data.positionals[0], runDirectory: data.options.run } };
};
