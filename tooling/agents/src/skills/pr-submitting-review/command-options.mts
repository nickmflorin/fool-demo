import { InvalidArgumentError } from '@larder/node-lib/cli';
import type { IGitClient } from '@tooling/github/client';
import { gitHubRepositoryOf } from '@tooling/github/pull-requests/references';
import { positiveIntegerOf } from '@tooling/lib/integers';
import type { GitHubRepository } from '@tooling/monorepo/model';
import type {
  ISubmissionGit,
  ReviewSubmissionDependencies,
} from '@tooling/monorepo/model/github/reviews/submission';

/**
 * Defines the dependencies of a review submission together with a git client that can read the
 * checkout's origin URL.
 */
export interface OriginReadingSubmissionDependencies extends ReviewSubmissionDependencies {
  readonly git: ISubmissionGit & Pick<IGitClient, 'getOriginUrl'>;
}

/**
 * Parses the value of a command's pull request option.
 *
 * @throws {InvalidArgumentError} The value is not a positive integer.
 */
export const pullRequestOptionOf = (value: string): number => {
  const pullRequest = positiveIntegerOf(value);
  if (pullRequest === null) {
    throw new InvalidArgumentError('expected a positive integer.');
  }
  return pullRequest;
};

/**
 * Parses the value of a command's repository option.
 *
 * @throws {InvalidArgumentError} The value is not an owner and a name.
 */
export const repositoryOptionOf = (value: string): GitHubRepository => {
  const repository = gitHubRepositoryOf(`https://github.com/${value}`);
  if (repository === null) {
    throw new InvalidArgumentError('expected <owner>/<name>.');
  }
  return repository;
};

/**
 * Reads the repository the checkout's origin remote names, or null where it names none on GitHub.
 */
export const originRepositoryOf = (
  git: Pick<IGitClient, 'getOriginUrl'>,
): GitHubRepository | null => {
  const originUrl = git.getOriginUrl();
  return originUrl === null ? null : gitHubRepositoryOf(originUrl);
};
