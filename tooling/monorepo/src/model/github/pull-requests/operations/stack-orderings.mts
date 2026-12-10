import type { Result } from '@tooling/lib/errors';

import type {
  IStackOrderings,
  OperationStackPair,
  ReadStackOrderingsOptions,
  StackOrdering,
  StackOrderingsOptions,
} from './types/index.mts';
import type { FeedbackThreadInput } from '../../reviews/feedback/types.mts';

import { Lazy } from '../../../base/lazy.mts';
import { PullRequestFilesReadError } from '../errors.mts';

import { OperationAbsentWord, RebaseOrder, StackOrderingPathIndent } from './constants.mts';

/**
 * Resolves, for each pull request below another in a stack, the files the upper changes that carry
 * the lower's open review findings.
 */
export class StackOrderings implements IStackOrderings {
  readonly #options: StackOrderingsOptions;
  readonly #parents = new Lazy(
    (): Map<number, number> =>
      new Map(this.#options.pairs.map(({ lower, upper }) => [upper, lower] as const)),
  );
  readonly #members = new Lazy((): StackOrdering[] =>
    Array.from(this.#parents.value.keys()).flatMap(upper =>
      this.#ancestorsOf(upper, new Set([upper])).map(lower => this.#orderingOf({ lower, upper })),
    ),
  );
  readonly #lines = new Lazy((): readonly string[] =>
    this.#members.value.flatMap(({ lower, sharedFiles, upper }) => [
      '',
      `#${lower} findings x #${upper} files: ` +
        `${sharedFiles.length === 0 ? OperationAbsentWord : sharedFiles.length} shared`,
      ...sharedFiles.map(path => `${StackOrderingPathIndent}${path}`),
    ]),
  );

  private constructor(options: StackOrderingsOptions) {
    this.#options = options;
  }

  public get lines(): readonly string[] {
    return this.#lines.value;
  }

  public get members(): readonly StackOrdering[] {
    return this.#members.value;
  }

  static #openFindingPathsOf(threads: readonly FeedbackThreadInput[]): string[] {
    return Array.from(
      new Set(
        threads.flatMap(({ isResolved, path }) => (isResolved || path === null ? [] : [path])),
      ),
    );
  }

  static #pathsOf(
    paths: ReadonlyMap<number, readonly string[]>,
    pullRequest: number,
  ): readonly string[] {
    const found = paths.get(pullRequest);
    if (found === undefined) {
      throw new Error(`The stack orderings were given no paths for pull request #${pullRequest}.`);
    }
    return found;
  }

  #ancestorsOf(pullRequest: number, seen: ReadonlySet<number>): readonly number[] {
    const parent = this.#parents.value.get(pullRequest);
    if (parent === undefined || seen.has(parent)) {
      return [];
    }
    return [parent, ...this.#ancestorsOf(parent, new Set([...seen, parent]))];
  }

  #orderingOf({ lower, upper }: OperationStackPair): StackOrdering {
    const findings = new Set(StackOrderings.#pathsOf(this.#options.openFindingPaths, lower));
    return {
      lower,
      sharedFiles: StackOrderings.#pathsOf(this.#options.changedFiles, upper)
        .filter(path => findings.has(path))
        .toSorted(),
      upper,
    };
  }

  /**
   * Resolves why the pairs describe no stack, or `null` where they describe one: a pull request
   * stacked on two others, or pairs that form a cycle.
   */
  public static defectOf(pairs: readonly OperationStackPair[]): null | string {
    const parents = new Map<number, number>();
    for (const { lower, upper } of pairs) {
      const parent = parents.get(upper);
      if (parent !== undefined && parent !== lower) {
        return `#${upper} is stacked on both #${parent} and #${lower}`;
      }
      parents.set(upper, lower);
    }
    for (const start of parents.keys()) {
      const seen = new Set([start]);
      let current = parents.get(start);
      while (current !== undefined) {
        if (seen.has(current)) {
          return `the stacked pairs form a cycle through #${current}`;
        }
        seen.add(current);
        current = parents.get(current);
      }
    }
    return null;
  }

  /**
   * Builds the orderings over open finding paths already read.
   */
  public static of(options: StackOrderingsOptions): StackOrderings {
    return new StackOrderings(options);
  }

  /**
   * Resolves the pull requests the pairs name, each once.
   */
  public static pullRequestsOf(pairs: readonly OperationStackPair[]): readonly number[] {
    return Array.from(new Set(pairs.flatMap(({ lower, upper }) => [lower, upper])));
  }

  /**
   * Reads the review threads of each lower pull request in the pairs and builds the orderings over
   * their open findings, failing on the first pull request whose threads cannot be read.
   */
  public static read({
    github,
    owner,
    repo,
    ...options
  }: ReadStackOrderingsOptions): Result<StackOrderings, PullRequestFilesReadError> {
    const openFindingPaths = new Map<number, readonly string[]>();
    for (const pullRequest of new Set(options.pairs.map(({ lower }) => lower))) {
      const threads = github.getReviewThreads({ owner, pullRequest, repo });
      if (threads.error !== undefined) {
        return {
          error: new PullRequestFilesReadError({
            cause: threads.error,
            detail: threads.error.message,
            pullRequest,
          }),
        };
      }
      openFindingPaths.set(pullRequest, StackOrderings.#openFindingPathsOf(threads.data));
    }
    return { data: StackOrderings.of({ ...options, openFindingPaths }) };
  }

  public lowersSharingFilesWith(upper: number): readonly number[] {
    return this.#members.value.flatMap(({ lower, sharedFiles, upper: stacked }) =>
      stacked === upper && sharedFiles.length > 0 ? [lower] : [],
    );
  }

  public parentOf(upper: number): null | number {
    return this.#parents.value.get(upper) ?? null;
  }

  public rebaseOrderOf(upper: number): RebaseOrder {
    if (
      this.#members.value.some(
        ({ sharedFiles, upper: stacked }) => stacked === upper && sharedFiles.length > 0,
      )
    ) {
      return RebaseOrder.Before;
    }
    return this.#parents.value.has(upper) ? RebaseOrder.After : RebaseOrder.None;
  }
}
