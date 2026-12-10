import { exitStatusOf } from '@larder/node-lib/cli';
import type { PushUnpushedResult, SnapshotResult } from '@tooling/monorepo/model';
import {
  BranchCoordinationEventKind,
  BranchSessions,
  RescueOutcomeKind,
  SessionActivityKind,
} from '@tooling/monorepo/model';

import type {
  ListRescueRefsArguments,
  RescueBranchArguments,
  RescueWorktreeArguments,
  RescueWorktreeEnvironment,
} from './types.mts';

import { parseRescueWorktreeArguments } from './arguments.mts';
import { RescueWorktreeCommandKind } from './constants.mts';

interface RescueStep {
  readonly line: string;
  readonly status: 0 | 1;
}

const pushStepOf = (result: PushUnpushedResult, branch: string): RescueStep => {
  switch (result.kind) {
    case RescueOutcomeKind.Failed:
      return {
        line: `Pushing the commits of ${branch} failed: ${result.error.message}`,
        status: 1,
      };
    case RescueOutcomeKind.NothingToPush:
      return { line: `Left alone: origin already holds every commit of ${branch}.`, status: 0 };
    case RescueOutcomeKind.Pushed:
      return { line: `Pushed ${branch} to ${result.head}.`, status: 0 };
    case RescueOutcomeKind.RejectedNonFastForward:
      return {
        line:
          `Left alone: origin refused ${branch} as a non-fast-forward, so another writer's ` +
          'commits are there.',
        status: 1,
      };
  }
};

const snapshotStepOf = (result: SnapshotResult, branch: string): RescueStep => {
  switch (result.kind) {
    case RescueOutcomeKind.Clean:
      return {
        line: `Left alone: the worktree of ${branch} holds no uncommitted work.`,
        status: 0,
      };
    case RescueOutcomeKind.Failed:
      return { line: `Snapshotting ${branch} failed: ${result.error.message}`, status: 1 };
    case RescueOutcomeKind.Snapshot:
      return { line: `Pushed the uncommitted work of ${branch} to ${result.ref}.`, status: 0 };
  }
};

const listRescueRefs = (
  { branch }: ListRescueRefsArguments,
  { output, rescue }: RescueWorktreeEnvironment,
): 0 | 1 => {
  const listed = rescue.list(branch ?? undefined);
  if (listed.error !== undefined) {
    output.error(listed.error.message);
    return 1;
  }
  if (listed.data.length === 0) {
    output.log('No rescue refs.');
    return 0;
  }
  for (const { ref, sha } of listed.data) {
    output.log(`${sha} ${ref}`);
  }
  return 0;
};

const rescueBranch = (
  { branch, session }: RescueBranchArguments,
  { coordinationOf, git, home, now, output, readLiveSessions, rescue }: RescueWorktreeEnvironment,
): 0 | 1 => {
  const worktree = git.getWorktreesByBranch().get(branch);
  if (worktree === undefined) {
    output.error(`No worktree holds ${branch}.`);
    return 1;
  }
  const live = readLiveSessions(home);
  if (live.error !== undefined) {
    output.error(live.error.message);
    return 1;
  }
  const writers = BranchSessions.ofLive({ home, live: live.data, selfSessionId: session })
    .activityOf({ branches: [branch], git, live: live.data, now, selfSessionId: session })
    .filter(({ activity }) => activity === SessionActivityKind.Writing);
  if (writers.length > 0) {
    const recorded = coordinationOf(branch).record({
      kind: BranchCoordinationEventKind.CheckpointRequested,
      sessionId: session,
      targetBranch: branch,
    });
    if (recorded.error !== undefined) {
      output.error(recorded.error.message);
      return 1;
    }
    output.log(
      `Requested a checkpoint of ${branch} from ${writers.map(({ name }) => name).join(', ')}; ` +
        'nothing was rescued.',
    );
    return 0;
  }
  const pushed = rescue.pushUnpushed(worktree, branch);
  const snapshot = rescue.snapshot(worktree, branch);
  const steps = [pushStepOf(pushed, branch), snapshotStepOf(snapshot, branch)];
  for (const { line } of steps) {
    output.log(line);
  }
  if (pushed.kind === RescueOutcomeKind.Pushed && pushed.oldHead !== null) {
    const recorded = coordinationOf(branch).record({
      forced: false,
      kind: BranchCoordinationEventKind.Pushed,
      newHead: pushed.head,
      oldHead: pushed.oldHead,
      sessionId: session,
    });
    if (recorded.error !== undefined) {
      output.error(recorded.error.message);
      return 1;
    }
  }
  if (snapshot.kind === RescueOutcomeKind.Snapshot) {
    const recorded = coordinationOf(branch).record({
      kind: BranchCoordinationEventKind.Rescued,
      ref: snapshot.ref,
      sessionId: session,
    });
    if (recorded.error !== undefined) {
      output.error(recorded.error.message);
      return 1;
    }
  }
  return steps.some(({ status }) => status === 1) ? 1 : 0;
};

const runCommand = (
  command: RescueWorktreeArguments,
  environment: RescueWorktreeEnvironment,
): 0 | 1 => {
  switch (command.kind) {
    case RescueWorktreeCommandKind.List:
      return listRescueRefs(command, environment);
    case RescueWorktreeCommandKind.Rescue:
      return rescueBranch(command, environment);
  }
};

/**
 * Runs the rescue command argv names and returns the process's exit status.
 */
export const main = (argv: readonly string[], environment: RescueWorktreeEnvironment): number => {
  const parsed = parseRescueWorktreeArguments(argv);
  if (parsed.error !== undefined) {
    return exitStatusOf(parsed.error, {
      error: text => environment.output.error(text),
      out: text => environment.output.log(text),
    });
  }
  return runCommand(parsed.data, environment);
};
