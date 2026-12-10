import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { gitHubRepositoryOf } from '@tooling/github/pull-requests/references';

import type { ReleaseClaimEnvironment, ReleasedBranch } from './types.mts';

import { parseReleaseClaimArguments } from './arguments.mts';

/**
 * Runs the release-claim command over its arguments and environment, and returns its exit status.
 */
export const main = (
  argv: readonly string[],
  { git, github, now, releases }: ReleaseClaimEnvironment,
): number => {
  const { data, error } = parseReleaseClaimArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const originUrl = git.getOriginUrl();
  const repository = originUrl === null ? null : gitHubRepositoryOf(originUrl);
  if (repository === null) {
    stdout.error('release-claim: the origin remote does not name a GitHub repository.');
    return 1;
  }
  const released: ReleasedBranch[] = [];
  for (const pullRequest of data.pullRequests) {
    const branch = github.getPullRequestHeadBranch({
      number: pullRequest,
      owner: repository.owner,
      repo: repository.repository,
    });
    if (branch === null) {
      stdout.error(`release-claim: no head branch was found for pull request #${pullRequest}.`);
      return 1;
    }
    released.push({ branch, pullRequest });
  }
  const recorded = releases.record({
    branches: released.map(({ branch }) => branch),
    releasedAt: now,
    sessionId: data.session,
  });
  if (recorded.error !== undefined) {
    stdout.error(`release-claim: ${recorded.error.message}`);
    return 1;
  }
  stdout.write(
    released
      .map(({ branch, pullRequest }) => `Released pull request #${pullRequest}: ${branch}`)
      .join('\n'),
  );
  return 0;
};
