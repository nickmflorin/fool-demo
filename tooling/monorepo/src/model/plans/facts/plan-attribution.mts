import type { Result } from '@tooling/lib/errors';

import type {
  PlanAttributionOptions,
  PlanCommit,
  PlanLanding,
  PlanPullRequestChanges,
} from './types.mts';

import { PlanAttributionCommitLimit } from '../../../config/plans.mts';
import { LineBreak } from '../constants.mts';
import { IssueReference } from '../document/index.mts';

import {
  ClosingKeywordLine,
  ConventionalCommitHeader,
  IntegrationBatchMention,
  TrailingPullRequestNumber,
} from './constants.mts';
import { PlanLandingsError } from './errors.mts';

/**
 * Resolves the pull requests that landed a path, from the newest commits touching it at a ref, and
 * which of a set of pull requests landed, from the commits at the ref that name them. A pull
 * request that only a batch commit's body names counts as landed once GitHub reports it merged.
 */
export class PlanAttribution {
  readonly #changesByPullRequest = new Map<number, PlanPullRequestChanges>();
  readonly #isLandedByPullRequest = new Map<number, boolean>();
  readonly #landingsByPath = new Map<string, readonly PlanLanding[]>();
  readonly #options: PlanAttributionOptions;

  private constructor(options: PlanAttributionOptions) {
    this.#options = options;
  }

  static #batchNumbersOf(commit: PlanCommit): readonly number[] {
    const number = TrailingPullRequestNumber.exec(commit.subject)?.at(1);
    return number === undefined ? [] : [Number(number)];
  }

  static #originalNumbersOf(body: string): readonly number[] {
    return [
      ...new Set(
        body
          .split(LineBreak)
          .flatMap(line =>
            ClosingKeywordLine.test(line)
              ? []
              : [...line.replace(ConventionalCommitHeader, '').matchAll(IssueReference)].flatMap(
                  match => match.slice(1, 2).map(Number),
                ),
          ),
      ),
    ];
  }

  static #originalsOf(commit: PlanCommit): readonly number[] {
    return IntegrationBatchMention.test(`${commit.subject}\n${commit.body}`)
      ? PlanAttribution.#originalNumbersOf(commit.body)
      : [];
  }

  static #unread(read: string, cause: Error): { readonly error: PlanLandingsError } {
    return { error: new PlanLandingsError({ cause, detail: `${read}: ${cause.message}` }) };
  }

  #changesOf(pullRequest: number): Result<PlanPullRequestChanges, PlanLandingsError> {
    const cached = this.#changesByPullRequest.get(pullRequest);
    if (cached !== undefined) {
      return { data: cached };
    }
    const changes = this.#options.github.readPullRequestChanges(pullRequest);
    if (changes.error !== undefined) {
      return PlanAttribution.#unread(
        `the merge state and changed paths of #${pullRequest}`,
        changes.error,
      );
    }
    this.#changesByPullRequest.set(pullRequest, changes.data);
    return { data: changes.data };
  }

  #commitsNaming(pullRequests: readonly number[]): Result<readonly PlanCommit[], Error> {
    return pullRequests.length === 0
      ? { data: [] }
      : this.#options.git.getCommitsNaming({ pullRequests, ref: this.#options.ref });
  }

  #landedOf(
    unread: readonly number[],
    commits: readonly PlanCommit[],
  ): Result<ReadonlySet<number>, PlanLandingsError> {
    const { cited, squashed } = commits.reduce<Record<'cited' | 'squashed', Set<number>>>(
      (numbers, commit) => {
        for (const number of PlanAttribution.#originalsOf(commit)) {
          numbers.cited.add(number);
        }
        for (const number of PlanAttribution.#batchNumbersOf(commit)) {
          numbers.squashed.add(number);
        }
        return numbers;
      },
      { cited: new Set(), squashed: new Set() },
    );
    const landed: number[] = [];
    for (const number of unread) {
      if (squashed.has(number)) {
        landed.push(number);
      } else if (cited.has(number)) {
        const changes = this.#changesOf(number);
        if (changes.error !== undefined) {
          return { error: changes.error };
        }
        if (changes.data.isMerged) {
          landed.push(number);
        }
      }
    }
    return { data: new Set(landed) };
  }

  #pullRequestsOf(commit: PlanCommit, path: string): Result<readonly number[], PlanLandingsError> {
    const batch = PlanAttribution.#batchNumbersOf(commit);
    const touching: number[] = [];
    for (const number of PlanAttribution.#originalsOf(commit)) {
      if (!batch.includes(number)) {
        const changes = this.#changesOf(number);
        if (changes.error !== undefined) {
          return { error: changes.error };
        }
        if (
          changes.data.isMerged &&
          changes.data.paths.some(changed => changed === path || changed.startsWith(`${path}/`))
        ) {
          touching.push(number);
        }
      }
    }
    return { data: touching.length > 0 ? touching : batch };
  }

  #readLandingsAt(path: string): Result<readonly PlanLanding[], PlanLandingsError> {
    const commits = this.#options.git.getCommitsTouching({
      limit: PlanAttributionCommitLimit,
      path,
      ref: this.#options.ref,
    });
    if (commits.error !== undefined) {
      return PlanAttribution.#unread(`the commits touching ${path}`, commits.error);
    }
    const landings: PlanLanding[] = [];
    for (const commit of commits.data) {
      const pullRequests = this.#pullRequestsOf(commit, path);
      if (pullRequests.error !== undefined) {
        return { error: pullRequests.error };
      }
      landings.push({ commit, pullRequests: pullRequests.data });
    }
    return { data: landings };
  }

  public static of(options: PlanAttributionOptions): PlanAttribution {
    return new PlanAttribution(options);
  }

  public landedAmong(pullRequests: readonly number[]): Result<ReadonlySet<number>, Error> {
    const unread = [...new Set(pullRequests)].filter(
      number => !this.#isLandedByPullRequest.has(number),
    );
    const commits = this.#commitsNaming(unread);
    if (commits.error !== undefined) {
      return { error: commits.error };
    }
    const landed = this.#landedOf(unread, commits.data);
    if (landed.error !== undefined) {
      return { error: landed.error };
    }
    for (const number of unread) {
      this.#isLandedByPullRequest.set(number, landed.data.has(number));
    }
    return {
      data: new Set(
        pullRequests.filter(number => this.#isLandedByPullRequest.get(number) === true),
      ),
    };
  }

  public landingsAt(path: string): Result<readonly PlanLanding[], PlanLandingsError> {
    const cached = this.#landingsByPath.get(path);
    if (cached !== undefined) {
      return { data: cached };
    }
    const landings = this.#readLandingsAt(path);
    if (landings.error === undefined) {
      this.#landingsByPath.set(path, landings.data);
    }
    return landings;
  }
}
