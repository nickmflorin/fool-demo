import type { Result } from '@tooling/lib/errors';

import type { IStackOrderings, OperationStackPair } from './operations/types/index.mts';
import type {
  PullRequestFootprint,
  PullRequestFootprintReadOptions,
  ReadPullRequestFootprintsOptions,
} from './types.mts';

import { Lazy } from '../../base/lazy.mts';

import { OriginRemotePrefix } from './constants.mts';
import { PullRequestFilesReadError } from './errors.mts';
import { PullRequestOverlaps } from './overlaps.mts';

/**
 * Owns the branches and the changed files of a set of pull requests.
 */
export class PullRequestFootprints {
  readonly #members: readonly PullRequestFootprint[];
  readonly #changedFiles = new Lazy(
    (): ReadonlyMap<number, readonly string[]> =>
      new Map(this.#members.map(({ changedFiles, number }) => [number, changedFiles] as const)),
  );
  readonly #overlaps = new Lazy(
    (): PullRequestOverlaps => PullRequestOverlaps.of(this.#changedFiles.value),
  );
  readonly #stackPairs = new Lazy((): readonly OperationStackPair[] => {
    const numbersByHeadRef = new Map(
      this.#members.map(({ headRef, number }) => [headRef, number] as const),
    );
    return this.#members.flatMap(({ baseRef, number }) => {
      const lower = numbersByHeadRef.get(baseRef);
      return lower === undefined ? [] : [{ lower, upper: number }];
    });
  });

  private constructor(members: readonly PullRequestFootprint[]) {
    this.#members = members;
  }

  public get changedFiles(): ReadonlyMap<number, readonly string[]> {
    return this.#changedFiles.value;
  }

  public get members(): readonly PullRequestFootprint[] {
    return this.#members;
  }

  public get overlaps(): PullRequestOverlaps {
    return this.#overlaps.value;
  }

  /**
   * The pairs of a pull request and a pull request in the set that is based on its head branch.
   */
  public get stackPairs(): readonly OperationStackPair[] {
    return this.#stackPairs.value;
  }

  private static readOne({
    git,
    github,
    owner,
    pullRequest,
    repo,
  }: PullRequestFootprintReadOptions): Result<PullRequestFootprint, PullRequestFilesReadError> {
    const status = github.getPullRequestStatus({ owner, pullRequest, repo });
    if (status.error !== undefined) {
      return {
        error: new PullRequestFilesReadError({
          cause: status.error,
          detail: status.error.message,
          pullRequest,
        }),
      };
    }
    const head = `${OriginRemotePrefix}${status.data.headRef}`;
    const mergeBase = git.getMergeBase({
      base: `${OriginRemotePrefix}${status.data.baseRef}`,
      head,
    });
    if (mergeBase.error !== undefined) {
      return {
        error: new PullRequestFilesReadError({
          cause: mergeBase.error,
          detail: mergeBase.error.message,
          pullRequest,
        }),
      };
    }
    const changed = git.getChangedPaths({ from: mergeBase.data, to: head });
    if (changed.error !== undefined) {
      return {
        error: new PullRequestFilesReadError({
          cause: changed.error,
          detail: changed.error.message,
          pullRequest,
        }),
      };
    }
    return {
      data: {
        baseRef: status.data.baseRef,
        changedFiles: changed.data,
        headRef: status.data.headRef,
        number: pullRequest,
      },
    };
  }

  public static of(members: readonly PullRequestFootprint[]): PullRequestFootprints {
    return new PullRequestFootprints(members);
  }

  /**
   * Reads the footprint of each numbered pull request after a fetch from origin, failing on the
   * first that cannot be read.
   */
  public static read({
    numbers,
    ...options
  }: ReadPullRequestFootprintsOptions): Result<PullRequestFootprints, PullRequestFilesReadError> {
    if (numbers.length === 0) {
      return { data: PullRequestFootprints.of([]) };
    }
    if (!options.git.fetchOrigin()) {
      return {
        error: new PullRequestFilesReadError({
          detail: 'the fetch from origin failed.',
          pullRequest: null,
        }),
      };
    }
    const members: PullRequestFootprint[] = [];
    for (const pullRequest of numbers) {
      const member = PullRequestFootprints.readOne({ ...options, pullRequest });
      if (member.error !== undefined) {
        return member;
      }
      members.push(member.data);
    }
    return { data: PullRequestFootprints.of(members) };
  }

  /**
   * Renders the overlap report as JSON: the shared files, each pull request's size and each stack
   * ordering.
   */
  public jsonWith(stacks: IStackOrderings): string {
    return JSON.stringify(
      {
        overlaps: this.overlaps.pairs,
        pullRequests: this.overlaps.sizes,
        stacks: stacks.members,
      },
      null,
      2,
    );
  }

  /**
   * Renders the overlap report as text: the shared files, then each stack ordering.
   */
  public textWith(stacks: IStackOrderings): string {
    return [...this.overlaps.lines, ...stacks.lines].join('\n');
  }
}
