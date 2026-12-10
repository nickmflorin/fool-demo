import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { PullRequestStates } from '@tooling/monorepo/model';

import type { PullRequestStateEnvironment } from './types.mts';

import { parsePullRequestStateArguments } from './arguments.mts';

/**
 * Prints the state of each pull request the command line names, as a report or as JSON.
 *
 * @param {readonly string[]} argv The command's arguments, without the node binary and the script.
 * @param {string} root The root of the checkout the command runs in.
 * @param {PullRequestStateEnvironment} environment What the command reads the states through.
 *
 * @returns {number} The exit status: 0 once printed, and nonzero on a usage or read failure.
 */
export const main = (
  argv: readonly string[],
  root: string,
  environment: PullRequestStateEnvironment,
): number => {
  const { data, error } = parsePullRequestStateArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const read = PullRequestStates.readAt({
    ...environment,
    checkoutRoot: root,
    numbers: data.numbers,
    selfSessionId: data.session,
    warn: notice => stdout.error(notice),
  });
  if (read.error !== undefined) {
    stdout.error(`pr-managing:state: ${read.error.message}`);
    return 1;
  }
  stdout.write(data.json ? read.data.states.documentJson : read.data.states.report);
  return 0;
};
