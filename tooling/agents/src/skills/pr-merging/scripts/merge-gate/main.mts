import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { gitHubRepositoryOf } from '@tooling/github/pull-requests/references';
import { CiRun, FeedbackInventory, MergeGate, PullRequestStatus } from '@tooling/monorepo/model';

import type { MergeGateEnvironment } from './types.mts';

import { parseMergeGateArguments } from './arguments.mts';

export const main = (argv: readonly string[], { git, github }: MergeGateEnvironment): number => {
  const { data, error } = parseMergeGateArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const originUrl = git.getOriginUrl();
  const repository = originUrl === null ? null : gitHubRepositoryOf(originUrl);
  if (repository === null) {
    stdout.error('merge-gate: the origin remote does not name a GitHub repository.');
    return 1;
  }
  const { owner, repository: repo } = repository;
  const status = github.getPullRequestStatus({ owner, pullRequest: data.pullRequest, repo });
  if (status.error !== undefined) {
    stdout.error(`merge-gate: ${status.error.message}`);
    return 1;
  }
  const reading = FeedbackInventory.read({
    coordinates: { owner, pullRequest: data.pullRequest, repo },
    source: github,
  });
  if (reading.error !== undefined) {
    stdout.error(`merge-gate: ${reading.error.message}`);
    return 1;
  }
  const runs = github.getCiRuns({ branch: status.data.baseRef });
  if (runs.error !== undefined) {
    stdout.error(`merge-gate: ${runs.error.message}`);
    return 1;
  }
  const after =
    data.after === null
      ? null
      : github.getPullRequestStatus({ owner, pullRequest: data.after, repo });
  if (after?.error !== undefined) {
    stdout.error(`merge-gate: ${after.error.message}`);
    return 1;
  }
  const gate = MergeGate.of({
    admin: data.admin,
    after: after === null ? null : PullRequestStatus.of(after.data),
    baseCi: CiRun.latestCompleted(runs.data),
    feedback: reading.data.inventory,
    status: PullRequestStatus.of(status.data),
  });
  stdout.write(gate.lines.join('\n'));
  return 0;
};
