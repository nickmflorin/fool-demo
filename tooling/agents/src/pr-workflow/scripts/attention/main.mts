import type { Output } from '@larder/node-lib/cli';
import { ArgumentsError, ArgumentsErrorKind, exitStatusOf } from '@larder/node-lib/cli';
import { AttentionCause } from '@tooling/monorepo/model/pr-workflow';

import type {
  AttentionArguments,
  AttentionCheckArguments,
  AttentionCommandContext,
  AttentionDeferArguments,
  AttentionEnvironment,
  AttentionReleaseArguments,
} from './types.mts';

import { parseAttentionArguments } from './arguments.mts';
import { AttentionSubcommand } from './constants.mts';

const usageStatusOf = (error: ArgumentsError, output: Output): number =>
  exitStatusOf(error, {
    error: text => output.error(text),
    out: text => output.log(text),
  });

const checkPullRequest = async (
  { json, pullRequest }: AttentionCheckArguments,
  { check, environment: { output, readsOf } }: AttentionCommandContext,
): Promise<0 | 1> => {
  const checked = check.check({ ...(await readsOf()), cause: AttentionCause.Tick, pullRequest });
  if (checked.error !== undefined) {
    output.error(checked.error.message);
    return 1;
  }
  if (json) {
    output.log(JSON.stringify(checked.data?.steps ?? [], null, 2));
    return 0;
  }
  const lines = checked.data?.stepLines ?? [];
  output.log(
    lines.length === 0 ? `Pull request ${pullRequest} calls for no steps.` : lines.join('\n'),
  );
  return 0;
};

const deferObligation = (
  { obligation, reason }: AttentionDeferArguments,
  { check, environment: { output } }: AttentionCommandContext,
): 0 | 1 => {
  const deferred = check.obligations.defer({ id: obligation, reason });
  if (deferred.error !== undefined) {
    output.error(deferred.error.message);
    return 1;
  }
  output.log(`Closed ${obligation} without acting on it: ${reason.trim()}`);
  return 0;
};

const releasePullRequest = (
  { pullRequest }: AttentionReleaseArguments,
  { check, environment: { output } }: AttentionCommandContext,
): 0 | 1 => {
  const released = check.release(pullRequest);
  if (released.error !== undefined) {
    output.error(released.error.message);
    return 1;
  }
  output.log(`Released pull request ${pullRequest}.`);
  return 0;
};

const runCommand = (
  command: AttentionArguments,
  context: AttentionCommandContext,
): 0 | 1 | Promise<0 | 1> => {
  switch (command.subcommand) {
    case AttentionSubcommand.Check:
      return checkPullRequest(command, context);
    case AttentionSubcommand.Defer:
      return deferObligation(command, context);
    case AttentionSubcommand.Release:
      return releasePullRequest(command, context);
  }
};

/**
 * Runs the `pr-attention` command: resolves the calling session and the pull request's head
 * branch, runs the subcommand the arguments name and returns the exit status.
 */
export const main = async (
  argv: readonly string[],
  environment: AttentionEnvironment,
): Promise<number> => {
  const parsed = parseAttentionArguments(argv);
  if (parsed.error !== undefined) {
    return usageStatusOf(parsed.error, environment.output);
  }
  const session = parsed.data.session ?? environment.session;
  if (session === undefined) {
    return usageStatusOf(
      new ArgumentsError({
        detail: '--session is needed where CLAUDE_CODE_SESSION_ID is not set',
        kind: ArgumentsErrorKind.Invalid,
      }),
      environment.output,
    );
  }
  const branch = environment.headBranchOf(parsed.data.pullRequest);
  if (branch === null) {
    environment.output.error(`No pull request ${parsed.data.pullRequest} was found on origin.`);
    return 1;
  }
  return runCommand(parsed.data, {
    check: environment.checkOf({ branch, session }),
    environment,
  });
};
