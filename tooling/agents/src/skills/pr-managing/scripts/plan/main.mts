import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { positiveIntegerOf } from '@tooling/lib/integers';
import {
  BranchCoordination,
  CachedPullRequestReads,
  OperationPlan,
  OperationUnits,
  ParallelReviewPlan,
  PullRequestFootprints,
  PullRequestStates,
  ReviewSchedule,
  StackOrderings,
} from '@tooling/monorepo/model';

import type { OperationPlanEnvironment } from './types.mts';

import { parseOperationPlanArguments } from './arguments.mts';

/**
 * Runs the plan command, which prints the schedule of the requested units over the state of their
 * pull requests, the files their stacks share, the corpus plans the run names and the readers
 * already running or done, and returns its exit status.
 *
 * With `--reviews`, the command prints the review view of that schedule in place of the whole
 * schedule.
 *
 * A pull request another session now owns has its queued units dropped. The command's one write is
 * to each pull request branch's coordination ledger, where it records the ownership events the
 * plan names for the calling session.
 */
export const main = async (
  argv: readonly string[],
  root: string,
  {
    git,
    github,
    harnessSubagentCap,
    home,
    loadConfig,
    now,
    readLiveSessions,
    sessions,
  }: OperationPlanEnvironment,
): Promise<number> => {
  const { data, error } = parseOperationPlanArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const loaded = await loadConfig();
  if (loaded.error !== undefined) {
    stdout.error(loaded.error.message);
    return 1;
  }
  const reads = CachedPullRequestReads.over(github);
  const read = PullRequestStates.readAt({
    checkoutRoot: root,
    git,
    github: reads,
    home,
    now,
    numbers: Array.from(
      new Set([...OperationUnits.pullRequestsRead(data), ...OperationUnits.restackLowersOf(data)]),
    ),
    readLiveSessions,
    selfSessionId: data.session,
    sessions,
    warn: notice => stdout.error(notice),
  });
  if (read.error !== undefined) {
    stdout.error(`pr-managing:plan: ${read.error.message}`);
    return 1;
  }
  const coordinates = { github: reads, owner: read.data.owner, repo: read.data.repo };
  const footprints = PullRequestFootprints.read({
    ...coordinates,
    git,
    numbers: StackOrderings.pullRequestsOf(data.stacks),
  });
  if (footprints.error !== undefined) {
    stdout.error(`pr-managing:plan: ${footprints.error.message}`);
    return 1;
  }
  const stacks = StackOrderings.read({
    ...coordinates,
    changedFiles: footprints.data.changedFiles,
    pairs: data.stacks,
  });
  if (stacks.error !== undefined) {
    stdout.error(`pr-managing:plan: ${stacks.error.message}`);
    return 1;
  }
  const shared = {
    config: loaded.data.config.parallel,
    harnessSubagentCap: positiveIntegerOf(harnessSubagentCap) ?? undefined,
    limits: data.limits,
  };
  const reviewsRead = ParallelReviewPlan.forOperations({
    ...shared,
    progress: data.progress,
    pullRequests: data.reviewPullRequests,
    selection: data.plans,
  });
  if (reviewsRead.error !== undefined) {
    stdout.error(`pr-managing:plan: ${reviewsRead.error.message}`);
    return 1;
  }
  const { members } = read.data.states;
  const baseHeadedRequests = OperationUnits.baseHeadedRequestsOf({
    requested: data.requested,
    stacks: data.stacks,
    states: members,
  });
  if (baseHeadedRequests.error !== undefined) {
    stdout.error(`pr-managing:plan: ${baseHeadedRequests.error.message}`);
    return 1;
  }
  const movedPullRequests = OperationUnits.movedPullRequestsOf({
    done: data.done,
    running: data.running,
    session: data.session,
    states: members,
  });
  for (const number of movedPullRequests) {
    stdout.error(
      `pr-managing:plan: another session now owns pull request ${number}, so its queued units ` +
        'are dropped and a running writer finishes',
    );
  }
  const plan = OperationPlan.of({
    ...shared,
    done: data.done,
    now,
    requested: baseHeadedRequests.data.filter(
      ({ pullRequest }) => !movedPullRequests.has(pullRequest),
    ),
    reviews: reviewsRead.data,
    running: data.running,
    stacks: stacks.data,
    states: members,
    takeovers: data.takeovers,
  });

  const recordOwnership = (): void => {
    for (const { branch, event } of plan.ownershipEventsOf(data.session)) {
      const recorded = BranchCoordination.at({
        branch,
        now: () => now,
        primaryCheckoutRoot: root,
      }).record(event);
      if (recorded.error !== undefined) {
        stdout.error(`pr-managing:plan: ${recorded.error.message}`);
      }
    }
  };
  if (data.reviews) {
    if (reviewsRead.data === null) {
      stdout.error(
        'pr-managing:plan: --reviews needs a review or re-review unit and its corpus plans ' +
          '(--plan or --run-plan)',
      );
      return 1;
    }
    const schedule = ReviewSchedule.of({ plan, reviews: reviewsRead.data });
    recordOwnership();
    stdout.write(data.json ? schedule.json : schedule.text);
    return 0;
  }
  recordOwnership();
  stdout.write(data.json ? plan.json : plan.text);
  return 0;
};
