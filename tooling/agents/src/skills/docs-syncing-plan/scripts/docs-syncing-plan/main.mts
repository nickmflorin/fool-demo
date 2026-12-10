import type { SyncingPlansArguments, SyncingPlansEnvironment } from './types.mts';

import { parseSyncingPlansArguments, refusedArgumentsStatusOf } from './arguments.mts';
import { SyncingPlansMode } from './constants.mts';
import { audit, left, report, sync } from './modes.mts';
import { outsideCheckout } from './run-directory.mts';

const dispatch = (args: SyncingPlansArguments, environment: SyncingPlansEnvironment): number => {
  switch (args.mode) {
    case SyncingPlansMode.Audit:
      return audit(args, environment);
    case SyncingPlansMode.Left:
      return left(args, environment);
    case SyncingPlansMode.Report:
      return report(args, environment);
    case SyncingPlansMode.Sync:
      return sync(args, environment);
  }
};

/**
 * Runs the docs-syncing-plan command in the given environment, and returns its exit status.
 */
export const main = (argv: readonly string[], environment: SyncingPlansEnvironment): number => {
  const { data, error } = parseSyncingPlansArguments(argv);
  if (error !== undefined) {
    return refusedArgumentsStatusOf(error);
  }
  if (data.runDirectory === undefined) {
    return dispatch(data, environment);
  }
  const runDirectory = outsideCheckout(data.runDirectory, environment.root);
  return runDirectory.error === undefined
    ? dispatch({ ...data, runDirectory: runDirectory.data }, environment)
    : refusedArgumentsStatusOf(runDirectory.error);
};
