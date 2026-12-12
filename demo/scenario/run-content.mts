import type { LockData } from './lock.mts';
import type { PlanLine } from './types.mts';
import type {
  RepositoryBranch,
  RepositoryComparison,
  RepositoryIssue,
  RepositoryPullRequest,
} from '../clients/repository-content.mts';

import { Issues, KeepLabel, MainBranch } from './content.mts';
import { issueLockKey } from './lock.mts';

type Commit = RepositoryComparison['commits'][number];

export interface RepositoryContent {
  readonly branches: readonly RepositoryBranch[];
  readonly issues: readonly RepositoryIssue[];
  /**
   * What the last seed recorded, or null where no seed ran from this checkout.
   */
  readonly lock: LockData | null;
  readonly pullRequests: readonly RepositoryPullRequest[];
}

const ClosingReference = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+#(\d+)/gi;

const IssueBranch = /^feat\/(\d+)-(.+)$/;

const RevertedSubject = /^Revert "(.*)"/;

const MergedPullRequest = /(?:^Merge pull request #|\(#)(\d+)(?: from |\)$)/;

const closedIssuesOf = ({ body }: RepositoryPullRequest): readonly number[] =>
  [...body.matchAll(ClosingReference)].map(match => Number(match.at(1)));

/**
 * Writes a title as the words of a branch name, which the branch an agent names may cut short.
 */
const slugOf = (title: string): string =>
  title
    .toLowerCase()
    .replaceAll("'", '')
    .replaceAll(/[^a-z0-9]+/g, '-');

const mergedNumberOf = (subject: string): null | number => {
  const number = MergedPullRequest.exec(subject)?.at(1);
  return number === undefined ? null : Number(number);
};

/**
 * Collects the listed commits that are reachable from the given ones, those included.
 */
const reachableFrom = (
  commits: ReadonlyMap<string, Commit>,
  shas: readonly string[],
): Set<string> => {
  const reached = new Set<string>();
  const waiting = [...shas];
  for (let sha = waiting.pop(); sha !== undefined; sha = waiting.pop()) {
    const commit = commits.get(sha);
    if (commit !== undefined && !reached.has(sha)) {
      reached.add(sha);
      waiting.push(...commit.parents);
    }
  }
  return reached;
};

const byNumber = (left: { readonly number: number }, right: { readonly number: number }): number =>
  left.number - right.number;

const isOpen = ({ state }: { readonly state: 'closed' | 'open' }): boolean => state === 'open';

/**
 * Tells what a demo run made from everything else in the repository, where several sessions also
 * push branches and open pull requests for the demo's own code.
 *
 * Being newer than the seed proves nothing, since that work goes on after it. A pull request is a
 * run's where it closes a seeded issue, where its branch is named for one
 * (`feat/<number>-<title>`), or where it is stacked on one of those.
 */
export class RunContent {
  /**
   * The open issues a reset closes: with a lock, every one opened since the seed, and without one,
   * only those that carry a seeded issue's title.
   */
  public get closingIssues(): readonly RepositoryIssue[] {
    return this.#content.issues
      .filter(issue => !issue.isPullRequest && isOpen(issue) && !issue.labels.includes(KeepLabel))
      .filter(({ number }) =>
        this.#content.lock === null
          ? this.#seededIssues.has(number)
          : !this.#content.lock.preserved.issues.includes(number),
      )
      .toSorted(byNumber);
  }

  /**
   * The open pull requests a reset closes.
   */
  public get closingPullRequests(): readonly RepositoryPullRequest[] {
    return this.#pullRequests
      .filter(pullRequest => isOpen(pullRequest) && !pullRequest.labels.includes(KeepLabel))
      .filter(({ number }) => this.#content.lock?.preserved.pullRequests.includes(number) !== true)
      .toSorted(byNumber);
  }

  /**
   * The branches a reset deletes: the heads of the pull requests it closes and, where a lock tells
   * which issues the seed filed, the other branches a run made for them.
   */
  public get deletingBranches(): readonly string[] {
    const closing = this.closingPullRequests;
    const closingNumbers = new Set(closing.map(({ number }) => number));
    const kept = new Set([
      MainBranch,
      ...(this.#content.lock?.preserved.branches ?? []),
      ...this.#content.pullRequests
        .filter(pullRequest => isOpen(pullRequest) && !closingNumbers.has(pullRequest.number))
        .flatMap(({ baseBranch, headBranch }) => [baseBranch, headBranch]),
    ]);
    const heads = new Set(
      (this.#content.lock === null ? closing : this.#pullRequests)
        .filter(({ isCrossRepository }) => !isCrossRepository)
        .map(({ headBranch }) => headBranch),
    );
    return this.#content.branches
      .map(({ name }) => name)
      .filter(name => !kept.has(name))
      .filter(
        name => heads.has(name) || (this.#content.lock !== null && this.#namesSeededIssue(name)),
      )
      .toSorted((left, right) => left.localeCompare(right));
  }

  /**
   * The branches and the open pull requests a reset leaves as they are.
   */
  public get leavesAlone(): PlanLine['leavesAlone'] {
    const deleting = new Set([MainBranch, ...this.deletingBranches]);
    const closing = new Set(this.closingPullRequests.map(({ number }) => number));
    return {
      branches: this.#content.branches
        .map(({ name }) => name)
        .filter(name => !deleting.has(name))
        .toSorted((left, right) => left.localeCompare(right)),
      pullRequests: this.#content.pullRequests
        .filter(pullRequest => isOpen(pullRequest) && !closing.has(pullRequest.number))
        .map(({ number }) => number)
        .toSorted((left, right) => left - right),
    };
  }

  readonly #content: RepositoryContent;
  readonly #pullRequests: readonly RepositoryPullRequest[];
  readonly #seededIssues: ReadonlyMap<number, string>;

  private constructor(content: RepositoryContent) {
    this.#content = content;
    this.#seededIssues = new Map(
      content.lock === null
        ? content.issues
            .filter(
              ({ isPullRequest, title }) =>
                !isPullRequest && Issues.some(issue => issue.title === title),
            )
            .map(({ number, title }) => [number, title])
        : Object.entries(content.lock.items)
            .filter(([key]) => key.startsWith(issueLockKey('')))
            .map(([key, { number }]) => [
              number,
              Issues.find(issue => issueLockKey(issue.key) === key)?.title ?? '',
            ]),
    );
    this.#pullRequests = this.#madeByRuns();
  }

  public static of(content: RepositoryContent): RunContent {
    return new RunContent(content);
  }

  /**
   * Lists the commits that no pull request of a run brought in.
   */
  public commitsFromElsewhere(commits: readonly Commit[]): readonly Commit[] {
    const bySha = new Map(commits.map(commit => [commit.sha, commit]));
    const broughtIn = new Set(
      commits
        .filter(({ subject }) => this.#isMerge(subject))
        .flatMap(({ parents, sha }) => {
          const onMain = reachableFrom(bySha, parents.slice(0, 1));
          return [
            sha,
            ...[...reachableFrom(bySha, parents.slice(1))].filter(merged => !onMain.has(merged)),
          ];
        }),
    );
    return commits.filter(({ sha }) => !broughtIn.has(sha));
  }

  /**
   * Lists the commits a run merged and nobody reverted since.
   */
  public mergesOf(commits: readonly Commit[]): readonly Commit[] {
    const reverted = new Set(
      commits.map(({ subject }) => mergedNumberOf(RevertedSubject.exec(subject)?.at(1) ?? '')),
    );
    return commits.filter(
      ({ subject }) => this.#isMerge(subject) && !reverted.has(mergedNumberOf(subject)),
    );
  }

  #isMerge(subject: string): boolean {
    const merged = mergedNumberOf(subject);
    return this.#pullRequests.some(({ number }) => number === merged);
  }

  #madeByRuns(): readonly RepositoryPullRequest[] {
    let made = this.#content.pullRequests.filter(
      pullRequest =>
        closedIssuesOf(pullRequest).some(number => this.#seededIssues.has(number)) ||
        this.#namesSeededIssue(pullRequest.headBranch),
    );
    for (;;) {
      const heads = new Set(
        made.map(({ headBranch }) => headBranch).filter(branch => branch !== MainBranch),
      );
      const next = this.#content.pullRequests.filter(
        pullRequest => made.includes(pullRequest) || heads.has(pullRequest.baseBranch),
      );
      if (next.length === made.length) {
        return made;
      }
      made = next;
    }
  }

  #namesSeededIssue(branch: string): boolean {
    const match = IssueBranch.exec(branch);
    const title = this.#seededIssues.get(Number(match?.at(1)));
    return title !== undefined && `${slugOf(title)}-`.startsWith(`${match?.at(2)}-`);
  }
}
