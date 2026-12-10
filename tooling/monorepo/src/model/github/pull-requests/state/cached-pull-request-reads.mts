import type { Result } from '@tooling/lib/errors';

import type { IPullRequestStatesGitHub, PullRequestReadOptions } from './types.mts';
import type { FeedbackThreadInput } from '../../reviews/feedback/types.mts';
import type { OpenPullRequestsOptions, PullRequestStatusInput } from '../types.mts';

/**
 * Resolves each pull request's status and review threads through a GitHub client once, answering
 * a repeated read of the same pull request with the first result.
 */
export class CachedPullRequestReads implements IPullRequestStatesGitHub {
  readonly #github: IPullRequestStatesGitHub;
  readonly #statuses = new Map<string, Result<PullRequestStatusInput, Error>>();
  readonly #threads = new Map<string, Result<readonly FeedbackThreadInput[], Error>>();

  private constructor(github: IPullRequestStatesGitHub) {
    this.#github = github;
  }

  static #cached<Read>(cache: Map<string, Read>, key: string, read: () => Read): Read {
    const cached = cache.get(key);
    if (cached !== undefined) {
      return cached;
    }
    const fresh = read();
    cache.set(key, fresh);
    return fresh;
  }

  static #keyOf({ owner, pullRequest, repo }: PullRequestReadOptions): string {
    return `${owner}/${repo}#${pullRequest}`;
  }

  public static over(github: IPullRequestStatesGitHub): CachedPullRequestReads {
    return new CachedPullRequestReads(github);
  }

  public getOpenPullRequests(options: OpenPullRequestsOptions): null | string {
    return this.#github.getOpenPullRequests(options);
  }

  public getPullRequestStatus(
    options: PullRequestReadOptions,
  ): Result<PullRequestStatusInput, Error> {
    return CachedPullRequestReads.#cached(
      this.#statuses,
      CachedPullRequestReads.#keyOf(options),
      () => this.#github.getPullRequestStatus(options),
    );
  }

  public getReviewThreads(
    options: PullRequestReadOptions,
  ): Result<readonly FeedbackThreadInput[], Error> {
    return CachedPullRequestReads.#cached(
      this.#threads,
      CachedPullRequestReads.#keyOf(options),
      () => this.#github.getReviewThreads(options),
    );
  }

  public getSignedInLogin(): null | string {
    return this.#github.getSignedInLogin();
  }
}
