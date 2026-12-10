import type { Output } from '@larder/node-lib/cli';
import { exitStatusOf } from '@larder/node-lib/cli';
import { StackedAfterPushSetting } from '@tooling/monorepo/config/pr-workflow';
import type { ReplayVerdict } from '@tooling/monorepo/model';
import {
  BranchCoordination,
  BranchCoordinationEventKind,
  PullRequestRebase,
  PullRequestStates,
  RebaseCause,
  RebaseRoute,
} from '@tooling/monorepo/model';

import type {
  ReplayArguments,
  ReplayedOptions,
  ReplayEnvironment,
  RoutedOptions,
} from './types.mts';

import { parseReplayArguments } from './arguments.mts';
import { DryRunNotice, RewriteGraceExitStatus } from './constants.mts';

const printLines = (lines: readonly string[], output: Output): void => {
  for (const line of lines) {
    output.log(line);
  }
};

const replayed = (
  rebase: PullRequestRebase,
  verdict: ReplayVerdict,
  { coordination, json, output, session }: ReplayedOptions,
): 0 | 1 => {
  const { data, error } = rebase.replay(verdict);
  if (error !== undefined) {
    output.error(error.message);
    return 1;
  }
  printLines(json ? [rebase.jsonOf(data)] : rebase.replayedLines(data), output);
  const recorded = coordination.record({
    forced: true,
    kind: BranchCoordinationEventKind.Pushed,
    newHead: data.head,
    oldHead: data.previousHead,
    sessionId: session,
  });
  if (recorded.error !== undefined) {
    output.error(recorded.error.message);
    return 1;
  }
  return 0;
};

const routed = (
  rebase: PullRequestRebase,
  { isApproved, isDryRun, json, session }: ReplayArguments,
  { coordination, headBranch, output }: RoutedOptions,
): 0 | 1 | typeof RewriteGraceExitStatus => {
  if (!json) {
    output.log(rebase.line);
  }
  switch (rebase.verdict.route) {
    case RebaseRoute.Grace:
      if (rebase.verdict.requestsCheckpoint && !isDryRun) {
        const { error } = coordination.record({
          kind: BranchCoordinationEventKind.CheckpointRequested,
          sessionId: session,
          targetBranch: headBranch,
        });
        if (error !== undefined) {
          output.error(error.message);
          return 1;
        }
      }
      printLines(json ? [rebase.jsonOf(null)] : [], output);
      return RewriteGraceExitStatus;
    case RebaseRoute.None:
    case RebaseRoute.Writer:
      printLines(json ? [rebase.jsonOf(null)] : [], output);
      return 0;
    case RebaseRoute.Replay:
      if (isDryRun) {
        printLines([json ? rebase.jsonOf(null) : DryRunNotice], output);
        return 0;
      }
      if (rebase.asksFirst && !isApproved) {
        printLines(json ? [rebase.jsonOf(null)] : [], output);
        return 0;
      }
      return replayed(rebase, rebase.verdict, { coordination, json, output, session });
  }
};

const replay = (
  replayArguments: ReplayArguments,
  environment: ReplayEnvironment,
): 0 | 1 | typeof RewriteGraceExitStatus => {
  const read = PullRequestStates.readAt({
    checkoutRoot: environment.root,
    git: environment.git,
    github: environment.github,
    home: environment.home,
    now: environment.now,
    numbers: [replayArguments.number],
    readLiveSessions: environment.readLiveSessions,
    selfSessionId: replayArguments.session,
    sessions: environment.sessions,
    warn: notice => environment.output.error(notice),
  });
  if (read.error !== undefined) {
    environment.output.error(`pr-rebasing:replay: ${read.error.message}`);
    return 1;
  }
  const state = read.data.states.members.at(0);
  if (state === undefined) {
    environment.output.error(
      `pr-rebasing:replay: no state was read for #${replayArguments.number}.`,
    );
    return 1;
  }
  const coordination = BranchCoordination.at({
    branch: state.headBranch,
    now: () => environment.now,
    primaryCheckoutRoot: environment.primaryCheckoutRoot,
  });
  const { data, error } = PullRequestRebase.read({
    cause: replayArguments.isStacked ? RebaseCause.Stacked : RebaseCause.Conflict,
    checkpointRequestedAt: coordination.checkpointRequestedAt(),
    git: environment.git,
    now: environment.now,
    oldBase: replayArguments.oldBase,
    policy: replayArguments.isStacked
      ? environment.settings.stackedPolicyOf(StackedAfterPushSetting.Rebase)
      : environment.settings.conflictsPolicy,
    sessionId: replayArguments.session,
    state,
  });
  if (error !== undefined) {
    environment.output.error(error.message);
    return 1;
  }
  return routed(data, replayArguments, {
    coordination,
    headBranch: state.headBranch,
    output: environment.output,
  });
};

/**
 * Runs the replay command argv names and returns the process's exit status, which is
 * {@link RewriteGraceExitStatus} while a rewrite waits out the grace and the command has replayed
 * nothing.
 */
export const main = (
  argv: readonly string[],
  environment: ReplayEnvironment,
): 0 | 1 | 2 | typeof RewriteGraceExitStatus => {
  const parsed = parseReplayArguments(argv);
  if (parsed.error !== undefined) {
    return exitStatusOf(parsed.error, {
      error: text => environment.output.error(text),
      out: text => environment.output.log(text),
    });
  }
  return replay(parsed.data, environment);
};
