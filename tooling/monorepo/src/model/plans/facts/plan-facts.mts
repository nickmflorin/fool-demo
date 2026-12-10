import { DateTime } from 'luxon';
import type { Result } from '@tooling/lib/errors';
import { parseJson } from '@tooling/lib/parse-json';

import type {
  IPlanGitHub,
  PlanDate,
  PlanFactsCollectOptions,
  PlanFactsData,
  PlanGatheredIssue,
  PlanIssue,
  PlanIssueGroup,
  PlanPullRequest,
} from './types.mts';
import type { PlanPathState } from '../../../config/plans.mts';
import type { Plan } from '../document/index.mts';

import { PlanIssueReason, PlanIssueSearchClosedWindowDays } from '../../../config/plans.mts';
import { Lazy } from '../../base/index.mts';
import { PlanPath } from '../document/index.mts';

import { PlanFactsError } from './errors.mts';
import { PlanSearchTerms } from './plan-search-terms.mts';
import { PlanFactsSchema } from './schemas.mts';

/**
 * Collects what a plan is judged against: the base commit, its tracked paths, the open pull
 * requests, the issues gathered for the plan, and the candidate issues a search of the plan's terms
 * found, with the terms the search left out and whether any search had results left unread.
 */
export class PlanFacts {
  readonly #data: PlanFactsData;
  readonly #issuesByNumber = new Lazy(
    (): Map<number, PlanGatheredIssue> =>
      new Map(this.#data.issues.map(issue => [issue.number, issue])),
  );
  readonly #locations = new Map<string, null | string>();
  readonly #pathStates = new Map<string, PlanPathState>();

  private constructor(data: PlanFactsData) {
    this.#data = data;
  }

  public get base(): string {
    return this.#data.base;
  }

  public get candidateIssues(): readonly PlanIssue[] {
    return this.#data.candidateIssues;
  }

  public get commitId(): string {
    return this.#data.commitId;
  }

  public get date(): PlanDate {
    return this.#data.date;
  }

  public get droppedSearchTermCount(): number {
    return this.#data.droppedSearchTermCount;
  }

  public get isIssueSearchTruncated(): boolean {
    return this.#data.isIssueSearchTruncated;
  }

  public get issues(): readonly PlanGatheredIssue[] {
    return this.#data.issues;
  }

  public get paths(): readonly string[] {
    return this.#data.paths;
  }

  public get pullRequests(): readonly PlanPullRequest[] {
    return this.#data.pullRequests;
  }

  static #failure(detail: string, cause: Error): { readonly error: PlanFactsError } {
    return { error: new PlanFactsError({ cause, detail }) };
  }

  static #gathered(groups: readonly PlanIssueGroup[]): readonly PlanGatheredIssue[] {
    const byNumber = new Map<number, PlanGatheredIssue>();
    for (const { issues, reason } of groups) {
      for (const issue of issues) {
        const known = byNumber.get(issue.number)?.reasons ?? [];
        byNumber.set(issue.number, {
          ...issue,
          reasons: known.includes(reason) ? known : [...known, reason],
        });
      }
    }
    return [...byNumber.values()].toSorted((left, right) => left.number - right.number);
  }

  static #issuesOf(
    plan: Plan,
    github: IPlanGitHub,
  ): Result<readonly PlanGatheredIssue[], PlanFactsError> {
    const named = github.readIssues([...new Set(plan.pages.flatMap(page => page.issueNumbers))]);
    if (named.error !== undefined) {
      return PlanFacts.#failure('the issues the plan names could not be read', named.error);
    }
    const searched = github.searchIssues(plan.path);
    if (searched.error !== undefined) {
      return PlanFacts.#failure('the issues naming the plan could not be searched', searched.error);
    }
    const mentions = searched.data.filter(issue => issue.body.includes(plan.path));
    const known = new Set([...named.data, ...mentions].map(issue => issue.number));
    const subIssues = github.readIssues([
      ...new Set(
        [...named.data, ...mentions].flatMap(issue =>
          issue.subIssues.filter(number => !known.has(number)),
        ),
      ),
    ]);
    if (subIssues.error !== undefined) {
      return PlanFacts.#failure('the sub-issues could not be read', subIssues.error);
    }
    const milestone = PlanFacts.#milestoneOf(plan, [...named.data, ...mentions, ...subIssues.data]);
    const milestoneIssues: Result<readonly PlanIssue[], Error> =
      milestone === null ? { data: [] } : github.readMilestoneIssues(milestone);
    if (milestoneIssues.error !== undefined) {
      return PlanFacts.#failure(
        `the issues of milestone ${milestone} could not be read`,
        milestoneIssues.error,
      );
    }
    return {
      data: PlanFacts.#gathered([
        { issues: named.data, reason: PlanIssueReason.Named },
        { issues: mentions, reason: PlanIssueReason.MentionsPlan },
        { issues: subIssues.data, reason: PlanIssueReason.SubIssue },
        { issues: milestoneIssues.data, reason: PlanIssueReason.Milestone },
      ]),
    };
  }

  static #isValidDateTime(value: DateTime): value is DateTime<true> {
    return value.isValid;
  }

  static #milestoneOf(plan: Plan, issues: readonly PlanIssue[]): null | number {
    const byNumber = new Map(issues.map(issue => [issue.number, issue]));
    const counts = new Map<number, number>();
    for (const page of plan.pages) {
      const milestone =
        page.phaseId === null || page.ownIssue === null
          ? null
          : (byNumber.get(page.ownIssue)?.milestone ?? null);
      if (milestone !== null) {
        counts.set(milestone.number, (counts.get(milestone.number) ?? 0) + 1);
      }
    }
    return (
      [...counts.entries()]
        .toSorted(([leftNumber, left], [rightNumber, right]) =>
          right === left ? leftNumber - rightNumber : right - left,
        )
        .at(0)
        ?.at(0) ?? null
    );
  }

  public static collect({
    base,
    date,
    git,
    github,
    plan,
  }: PlanFactsCollectOptions): Result<PlanFacts, PlanFactsError> {
    const commitId = git.getCommitId(base);
    if (commitId.error !== undefined) {
      return PlanFacts.#failure(`the base ${base} does not resolve to a commit`, commitId.error);
    }
    const paths = git.getTrackedPaths(commitId.data);
    if (paths.error !== undefined) {
      return PlanFacts.#failure(`the tracked paths at ${base} could not be listed`, paths.error);
    }
    const pullRequests = github.readOpenPullRequests();
    if (pullRequests.error !== undefined) {
      return PlanFacts.#failure('the open pull requests could not be read', pullRequests.error);
    }
    const issues = PlanFacts.#issuesOf(plan, github);
    if (issues.error !== undefined) {
      return issues;
    }
    const closedSince = DateTime.fromISO(date, { zone: 'utc' }).minus({
      days: PlanIssueSearchClosedWindowDays,
    });
    if (!PlanFacts.#isValidDateTime(closedSince)) {
      return PlanFacts.#failure(
        `the date ${date} is not a calendar date`,
        new RangeError(String(closedSince.invalidExplanation)),
      );
    }
    const terms = PlanSearchTerms.of(plan);
    const searched = github.searchIssuesMatching({ closedSince, queries: terms.queries });
    if (searched.error !== undefined) {
      return PlanFacts.#failure(
        "the issues matching the plan's terms could not be searched",
        searched.error,
      );
    }
    const linked = new Set(issues.data.map(issue => issue.number));
    return {
      data: new PlanFacts({
        base,
        candidateIssues: searched.data.issues.filter(issue => !linked.has(issue.number)),
        commitId: commitId.data,
        date,
        droppedSearchTermCount: terms.droppedTermCount,
        isIssueSearchTruncated: searched.data.isTruncated,
        issues: issues.data,
        paths: paths.data,
        pullRequests: pullRequests.data,
      }),
    };
  }

  public static of(data: PlanFactsData): PlanFacts {
    return new PlanFacts(data);
  }

  public static parse(text: string): Result<PlanFacts, PlanFactsError> {
    const json = parseJson(text);
    if (json.error !== undefined) {
      return PlanFacts.#failure(json.error.message, json.error);
    }
    const parsed = PlanFactsSchema.safeParse(json.data);
    return parsed.success
      ? { data: new PlanFacts(parsed.data) }
      : PlanFacts.#failure(parsed.error.message, parsed.error);
  }

  public issue(number: number): null | PlanGatheredIssue {
    return this.#issuesByNumber.value.get(number) ?? null;
  }

  public locationOf(namedPath: string): null | string {
    const cached = this.#locations.get(namedPath);
    if (cached !== undefined) {
      return cached;
    }
    const path = PlanPath.of(namedPath);
    const location = this.#data.paths.reduce<null | string>(
      (found, repositoryPath) => found ?? path.locationIn(repositoryPath),
      null,
    );
    this.#locations.set(namedPath, location);
    return location;
  }

  public pathState(namedPath: string): PlanPathState {
    const cached = this.#pathStates.get(namedPath);
    if (cached !== undefined) {
      return cached;
    }
    const state = PlanPath.of(namedPath).stateIn(this.#data.paths);
    this.#pathStates.set(namedPath, state);
    return state;
  }

  public toJSON(): PlanFactsData {
    return this.#data;
  }
}
