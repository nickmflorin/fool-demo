import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { PullRequestStatusBoard } from '@tooling/monorepo/model';

import type { StatusEnvironment } from './types.mts';

import { parseStatusArguments } from './arguments.mts';
import { StatusAction } from './constants.mts';

/**
 * Records, drops or shows a pull request's status on the orchestrating session's board.
 *
 * @param {readonly string[]} argv The command's arguments, without the node binary and the script.
 * @param {StatusEnvironment} environment What the command keeps the board with.
 *
 * @returns {number} The exit status: 0 on success, and nonzero on a usage or write failure.
 */
export const main = (
  argv: readonly string[],
  { now, primaryCheckoutRoot }: StatusEnvironment,
): number => {
  const parsed = parseStatusArguments(argv);
  if (parsed.error !== undefined) {
    return exitStatusOf(parsed.error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const board = PullRequestStatusBoard.at({
    primaryCheckoutRoot,
    sessionId: parsed.data.sessionId,
  });
  switch (parsed.data.action) {
    case StatusAction.Drop: {
      const dropped = board.drop(parsed.data.number);
      if (dropped.error !== undefined) {
        stdout.error(`status: ${dropped.error.message}`);
        return 1;
      }
      return 0;
    }
    case StatusAction.Record: {
      const recorded = board.record(parsed.data.input, now);
      if (recorded.error !== undefined) {
        stdout.error(`status: ${recorded.error.message}`);
        return 1;
      }
      stdout.write(recorded.data.line(now));
      return 0;
    }
    case StatusAction.Show:
      stdout.write(board.lines(now).join('\n'));
      return 0;
  }
};
