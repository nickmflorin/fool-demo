import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { PlanScaffold } from '@tooling/monorepo/model';

import type { DateTime } from 'luxon';

import { parseScaffoldArguments } from './arguments.mts';

/**
 * Runs the scaffold command in a checkout at the given time, and returns its exit status.
 */
export const main = (
  argv: readonly string[],
  root: string,
  { now }: { readonly now: DateTime },
): number => {
  const { data, error } = parseScaffoldArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const created = PlanScaffold.at(root).create({ ...data, now });
  if (created.error !== undefined) {
    stdout.error(created.error.message);
    return 1;
  }
  for (const path of created.data) {
    stdout.write(path);
  }
  return 0;
};
