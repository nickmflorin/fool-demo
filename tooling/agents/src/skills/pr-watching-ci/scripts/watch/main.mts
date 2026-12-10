import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { gitHubRepositoryOf } from '@tooling/github/pull-requests/references';
import type { BaseConflict } from '@tooling/monorepo/model';
import { PullRequestStatus, WatchedPullRequests } from '@tooling/monorepo/model';

import type { WatchEnvironment } from './types.mts';

import { parseWatchArguments } from './arguments.mts';

const MillisecondsPerMinute = 60_000;

const MillisecondsPerSecond = 1000;

const readRound = (
  { git, github, since }: Pick<WatchEnvironment, 'git' | 'github'> & { readonly since: string },
  {
    conflicts,
    latest,
    owner,
    pullRequests,
    repo,
  }: {
    readonly conflicts: Map<number, BaseConflict>;
    readonly latest: Map<number, PullRequestStatus>;
    readonly owner: string;
    readonly pullRequests: readonly number[];
    readonly repo: string;
  },
): boolean =>
  pullRequests
    .map(pullRequest => {
      const { data, error } = github.getPullRequestStatus({ owner, pullRequest, repo });
      if (error !== undefined) {
        stdout.write(`#${pullRequest} read failed: ${error.message}`);
        return false;
      }
      const status = PullRequestStatus.of(data);
      const previous = latest.get(pullRequest) ?? null;
      const reading = status.needsConflictRead(previous)
        ? status.readConflicts({ git, previous: conflicts.get(pullRequest) ?? null })
        : { conflict: conflicts.get(pullRequest) ?? null, events: [] };
      const lines = status.linesSince(previous, { since });
      const actionable = status.hasActionableEvents(previous, { since });
      latest.set(pullRequest, status);
      if (reading.conflict !== null) {
        conflicts.set(pullRequest, reading.conflict);
      }
      for (const line of [...lines, ...reading.events.map(event => event.line)]) {
        stdout.write(`#${pullRequest} ${status.shortHeadSha}: ${line}`);
      }
      return actionable;
    })
    .includes(true);

export const main = async (
  argv: readonly string[],
  { git, github, now, sleep }: WatchEnvironment,
): Promise<number> => {
  const { data, error } = parseWatchArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const originUrl = git.getOriginUrl();
  const repository = originUrl === null ? null : gitHubRepositoryOf(originUrl);
  if (repository === null) {
    stdout.error('pr-watching-ci:watch: the origin remote does not name a GitHub repository.');
    return 1;
  }
  const startedAt = now();
  const since = new Date(startedAt).toISOString();
  const deadline = startedAt + data.budgetMinutes * MillisecondsPerMinute;
  const latest = new Map<number, PullRequestStatus>();
  const conflicts = new Map<number, BaseConflict>();
  for (;;) {
    const printed = readRound(
      { git, github, since },
      {
        conflicts,
        latest,
        owner: repository.owner,
        pullRequests: data.pullRequests,
        repo: repository.repository,
      },
    );
    const endLine = WatchedPullRequests.of(
      data.pullRequests.flatMap(pullRequest => latest.get(pullRequest) ?? []),
    ).endLine({ expected: data.pullRequests.length, until: data.until });
    if (endLine !== null) {
      stdout.write(endLine);
      return 0;
    }
    if (data.firstEvent && printed) {
      return 0;
    }
    if (now() >= deadline) {
      stdout.write(`watch budget reached after ${data.budgetMinutes} minutes`);
      return 0;
    }
    await sleep(data.intervalSeconds * MillisecondsPerSecond);
  }
};
