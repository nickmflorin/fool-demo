import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { BackgroundSession } from '@tooling/monorepo/model';

import type { CloseSessionEnvironment } from './types.mts';

import { parseCloseSessionArguments } from './arguments.mts';

/**
 * Runs the close-session command, which stops and removes the named background session, and returns
 * its exit status.
 */
export const main = (
  argv: readonly string[],
  root: string,
  { readAllSessions, readLiveSessions, runner }: CloseSessionEnvironment,
): number => {
  const { data, error } = parseCloseSessionArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const closed = BackgroundSession.named({
    cwd: root,
    name: data.name,
    readAllSessions,
    readLiveSessions,
    runner,
  }).close();
  if (closed.error !== undefined) {
    stdout.error(closed.error.message);
    return 1;
  }
  stdout.write(closed.data);
  return 0;
};
