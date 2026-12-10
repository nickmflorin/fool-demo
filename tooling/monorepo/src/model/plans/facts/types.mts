import type { Result } from '@tooling/lib/errors';

import type { PlanFacts } from './plan-facts.mts';
import type {
  PlanCommitSchema,
  PlanFactsSchema,
  PlanGatheredIssueSchema,
  PlanIssueSchema,
  PlanPullRequestSchema,
} from './schemas.mts';
import type {
  PlanIssueCoverage,
  PlanIssueDriftKind,
  PlanIssueReason,
  PlanRelationReason,
} from '../../../config/plans.mts';
import type { IPlanTree, Plan, PlanItem, PlanPage } from '../document/index.mts';
import type { DateTime } from 'luxon';
import type { z } from 'zod';

/**
 * Defines a calendar date written year first, as plan notes and facts carry it.
 */
export type PlanDate = `${number}-${number}-${number}`;

export type PlanCommit = z.infer<typeof PlanCommitSchema>;

export type PlanIssue = z.infer<typeof PlanIssueSchema>;

export type PlanPullRequest = z.infer<typeof PlanPullRequestSchema>;

export type PlanGatheredIssue = z.infer<typeof PlanGatheredIssueSchema>;

export type PlanFactsData = z.infer<typeof PlanFactsSchema>;

/**
 * Defines which commits touching a path at a ref are read, newest first.
 */
export interface PlanCommitsOptions {
  readonly limit: number;
  readonly path: string;
  readonly ref: string;
}

/**
 * Defines the git reads that a plan's facts, and its attribution of landed work to pull requests,
 * need.
 */
export interface IPlanGit extends IPlanTree {
  /**
   * Resolves a ref to the full id of the commit it names, or returns an error where git cannot
   * resolve it to a commit.
   */
  getCommitId(ref: string): Result<string, Error>;
  /**
   * Reads the commits reachable from a ref whose message holds `#` followed by any of the pull
   * request numbers.
   *
   * The numbers are matched as text, so a search for the number 12 also returns a commit whose
   * message holds `#` only before the longer number 123.
   */
  getCommitsNaming(options: PlanNamingCommitsOptions): Result<readonly PlanCommit[], Error>;
  /**
   * Reads the commits reachable from a ref that touch a path, newest first and no more of them than
   * the limit.
   *
   * The path names a file or a directory from the repository root and is never read as a pattern. A
   * path that no reachable commit touched reads as an empty list rather than an error.
   */
  getCommitsTouching(options: PlanCommitsOptions): Result<readonly PlanCommit[], Error>;
}

/**
 * Defines which pull requests a search for the commits naming them covers, and the ref it searches.
 */
export interface PlanNamingCommitsOptions {
  readonly pullRequests: readonly number[];
  readonly ref: string;
}

/**
 * Defines the GitHub reads that gather a plan's issues, its open pull requests and the issues its
 * search terms match, and that read a pull request's merge state and changed paths.
 */
export interface IPlanGitHub {
  /**
   * Reads the issue or pull request that each number identifies.
   *
   * A number that identifies neither is left out of the result and does not fail the read. A pull
   * request in the result carries a null state reason and no sub-issues.
   */
  readIssues(numbers: readonly number[]): Result<readonly PlanIssue[], Error>;
  /**
   * Reads every issue in a milestone, open and closed, with pull requests left out. A number that
   * identifies no milestone of the repository reads as an empty list.
   */
  readMilestoneIssues(milestone: number): Result<readonly PlanIssue[], Error>;
  /**
   * Reads every open pull request of the repository, drafts included, each with all the paths that
   * GitHub reports it changes.
   */
  readOpenPullRequests(): Result<readonly PlanPullRequest[], Error>;
  /**
   * Reads whether a pull request merged, with all the paths that GitHub reports it changes.
   *
   * A number that identifies no pull request is not an error: it reads as unmerged with no paths.
   */
  readPullRequestChanges(pullRequest: number): Result<PlanPullRequestChanges, Error>;
  /**
   * Searches the bodies of the repository's issues for a text, open and closed issues alike and
   * pull requests left out, and gives the matches from every page of results.
   *
   * GitHub's search splits a path into tokens, so the body of a matched issue need not hold the
   * text as written.
   */
  searchIssues(text: string): Result<readonly PlanIssue[], Error>;
  /**
   * Searches the repository's issues, its pull requests left out, for each query twice, once among
   * the open issues and once among those closed since the search's date, and gives each issue
   * found once.
   */
  searchIssuesMatching(search: PlanIssueSearch): Result<PlanIssueMatches, Error>;
}

/**
 * Defines what GitHub reports of a pull request's changes: whether it merged, and the paths it
 * changes.
 */
export interface PlanPullRequestChanges {
  /**
   * Whether GitHub reports the pull request merged, into any base branch.
   *
   * A batch's original pull requests are closed into their integration branch, and GitHub still
   * reports each of them merged.
   */
  readonly isMerged: boolean;
  readonly paths: readonly string[];
}

/**
 * Defines the issues a search of a plan's terms found, with whether any search had results past
 * the first page, which is the only page read.
 */
export interface PlanIssueMatches {
  readonly issues: readonly PlanIssue[];
  readonly isTruncated: boolean;
}

/**
 * Defines a search of a plan's terms: its queries, and the date from which a closed issue counts
 * as recently closed.
 */
export interface PlanIssueSearch {
  readonly closedSince: DateTime<true>;
  readonly queries: readonly string[];
}

/**
 * Defines an open pull request the plan does not link that may belong to it, with the plan's
 * directories it changes and the phase title words its title shares.
 */
export interface PlanCandidatePullRequest {
  readonly directories: readonly string[];
  readonly pullRequest: PlanPullRequest;
  readonly titleWords: readonly string[];
}

/**
 * Defines the pool of issues and pull requests that may belong to a plan without the plan linking
 * them, with what the pool's cap and the search of the plan's terms left out.
 */
export interface PlanCandidates {
  readonly droppedCandidateCount: number;
  readonly droppedSearchTermCount: number;
  readonly isIssueSearchTruncated: boolean;
  readonly issues: readonly PlanIssue[];
  readonly pullRequests: readonly PlanCandidatePullRequest[];
}

/**
 * Defines what {@link PlanFacts.collect} gathers a plan's facts from.
 */
export interface PlanFactsCollectOptions {
  readonly base: string;
  readonly date: PlanDate;
  readonly git: IPlanGit;
  readonly github: IPlanGitHub;
  readonly plan: Plan;
}

/**
 * Defines the issues gathered into a plan's facts for one reason.
 */
export interface PlanIssueGroup {
  readonly issues: readonly PlanIssue[];
  readonly reason: PlanIssueReason;
}

/**
 * Defines the git and GitHub reads, and the ref, that {@link PlanAttribution} attributes landed
 * work through.
 */
export interface PlanAttributionOptions {
  readonly git: Pick<IPlanGit, 'getCommitsNaming' | 'getCommitsTouching'>;
  readonly github: Pick<IPlanGitHub, 'readPullRequestChanges'>;
  readonly ref: string;
}

/**
 * Defines a commit that touched a path, with the pull requests it is attributed to.
 */
export interface PlanLanding {
  readonly commit: PlanCommit;
  readonly pullRequests: readonly number[];
}

/**
 * Defines the plan and the facts that {@link PlanRelations} relates.
 */
export interface PlanRelationsOptions {
  readonly facts: PlanFacts;
  readonly plan: Plan;
}

/**
 * Defines an open pull request that relates to a plan, with the reasons it relates and the open
 * items whose named files it changes.
 */
export interface PlanRelatedPullRequest {
  readonly items: readonly PlanItem[];
  readonly pullRequest: PlanPullRequest;
  readonly reasons: readonly PlanRelationReason[];
}

/**
 * Defines a page with open items and no open issue, with the closed issues it has where it has
 * any.
 */
export interface PlanUncoveredPart {
  readonly coverage: PlanIssueCoverage;
  readonly issues: readonly PlanGatheredIssue[];
  readonly page: PlanPage;
}

/**
 * Defines a page whose own issue is in a state its items disagree with.
 */
export interface PlanIssueDrift {
  readonly issue: PlanGatheredIssue;
  readonly kind: PlanIssueDriftKind;
  readonly page: PlanPage;
}

/**
 * Defines a page another page depends on that still has open items.
 */
export interface PlanOpenDependency {
  readonly openItems: number;
  readonly page: PlanPage;
}

/**
 * Defines the open work on one page of a plan.
 */
export interface PlanPageSummary {
  readonly openIssues: readonly PlanGatheredIssue[];
  readonly openItems: number;
  readonly page: PlanPage;
  readonly pullRequests: readonly PlanRelatedPullRequest[];
}

/**
 * Defines a page with open work, with the unfinished pages it waits on.
 */
export interface PlanNextWork extends PlanPageSummary {
  readonly unfinishedDependencies: readonly PlanOpenDependency[];
}
