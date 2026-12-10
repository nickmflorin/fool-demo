import type { PlanFacts } from './plan-facts.mts';
import type {
  PlanCandidatePullRequest,
  PlanCandidates,
  PlanGatheredIssue,
  PlanIssueDrift,
  PlanNextWork,
  PlanOpenDependency,
  PlanPageSummary,
  PlanPullRequest,
  PlanRelatedPullRequest,
  PlanRelationsOptions,
  PlanUncoveredPart,
} from './types.mts';
import type { Plan, PlanItem, PlanPage } from '../document/index.mts';

import {
  PlanCandidatePoolLimit,
  PlanIssueCoverage,
  PlanIssueDriftKind,
  PlanIssueKind,
  PlanIssueState,
  PlanIssueStates,
  PlanRelationReason,
  PlanSharedTitleWordMinimum,
} from '../../../config/plans.mts';
import { Lazy } from '../../base/index.mts';
import { IssueReference, PlanPath } from '../document/index.mts';

import { PlanSearchTerms } from './plan-search-terms.mts';

/**
 * Relates a plan to its facts: the open pull requests that touch it, the issues it has and lacks,
 * the pages whose work is next, and the capped pool of issues and pull requests that may belong to
 * it without the plan linking them.
 */
export class PlanRelations {
  readonly #facts: PlanFacts;
  readonly #related = new Lazy((): readonly PlanRelatedPullRequest[] =>
    this.#facts.pullRequests.flatMap(pullRequest => {
      const relation = this.#relationOf(pullRequest);
      return relation.reasons.length === 0 ? [] : [relation];
    }),
  );
  readonly #candidates = new Lazy((): PlanCandidates => {
    const linked = new Set([
      ...this.#facts.issues.map(issue => issue.number),
      ...this.#related.value.map(({ pullRequest }) => pullRequest.number),
    ]);
    const pullRequests = this.#facts.pullRequests.flatMap(pullRequest =>
      linked.has(pullRequest.number) ? [] : this.#candidateOf(pullRequest),
    );
    const keptPullRequests = pullRequests.slice(0, PlanCandidatePoolLimit);
    const keptIssues = this.#facts.candidateIssues
      .toSorted(
        (left, right) =>
          PlanIssueStates[left.state].rank - PlanIssueStates[right.state].rank ||
          right.number - left.number,
      )
      .slice(0, PlanCandidatePoolLimit - keptPullRequests.length);
    return {
      droppedCandidateCount:
        pullRequests.length +
        this.#facts.candidateIssues.length -
        keptPullRequests.length -
        keptIssues.length,
      droppedSearchTermCount: this.#facts.droppedSearchTermCount,
      isIssueSearchTruncated: this.#facts.isIssueSearchTruncated,
      issues: keptIssues,
      pullRequests: keptPullRequests,
    };
  });
  readonly #plan: Plan;
  readonly #namedIssues = new Lazy(
    (): Set<number> => new Set(this.#plan.pages.flatMap(page => page.issueNumbers)),
  );
  readonly #openItemPaths = new Lazy((): readonly (readonly [PlanItem, readonly PlanPath[]])[] =>
    this.#plan.workItems.flatMap(item =>
      item.isChecked || item.isSuperseded
        ? []
        : [
            [
              item,
              item.namedPaths.map(named => PlanPath.of(named)).filter(path => path.isJudgeable),
            ] as const,
          ],
    ),
  );
  readonly #searchTerms = new Lazy((): PlanSearchTerms => PlanSearchTerms.of(this.#plan));

  private constructor({ facts, plan }: PlanRelationsOptions) {
    this.#facts = facts;
    this.#plan = plan;
  }

  public get candidates(): PlanCandidates {
    return this.#candidates.value;
  }

  public get issueDrift(): readonly PlanIssueDrift[] {
    return this.#plan.workPages.flatMap(page => {
      const issue = page.ownIssue === null ? null : this.#facts.issue(page.ownIssue);
      const kind = issue === null ? null : PlanRelations.#driftOf(page, issue);
      return issue === null || kind === null ? [] : [{ issue, kind, page }];
    });
  }

  public get nextWork(): readonly PlanNextWork[] {
    return this.#plan.workPages
      .filter(page => page.items.some(item => PlanRelations.#isOpen(item)))
      .map(page => ({
        ...this.#summaryOf(page),
        unfinishedDependencies: this.#unfinishedDependenciesOf(page),
      }))
      .toSorted(
        (left, right) =>
          left.unfinishedDependencies.length - right.unfinishedDependencies.length ||
          PlanRelations.#phaseOrder(left.page.phaseId, right.page.phaseId),
      );
  }

  public get pageSummaries(): readonly PlanPageSummary[] {
    const drifted = new Set([
      ...this.#plan.statusDrift.map(({ row }) => row.pagePath),
      ...this.issueDrift.map(({ page }) => page.relativePath),
    ]);
    return this.#plan.workPages
      .filter(
        page =>
          drifted.has(page.relativePath) || page.items.some(item => PlanRelations.#isOpen(item)),
      )
      .toSorted((left, right) => PlanRelations.#phaseOrder(left.phaseId, right.phaseId))
      .map(page => this.#summaryOf(page));
  }

  public get partsWithoutOpenIssue(): readonly PlanUncoveredPart[] {
    return this.#plan.workPages.flatMap(page => {
      const issues = this.#issuesOf(page);
      if (
        !page.items.some(item => PlanRelations.#isOpen(item)) ||
        issues.some(issue => issue.state === PlanIssueState.Open)
      ) {
        return [];
      }
      return [
        {
          coverage: issues.length === 0 ? PlanIssueCoverage.None : PlanIssueCoverage.ClosedOnly,
          issues,
          page,
        },
      ];
    });
  }

  public get relatedPullRequests(): readonly PlanRelatedPullRequest[] {
    return this.#related.value;
  }

  public get unnamedIssues(): readonly PlanGatheredIssue[] {
    return this.#facts.issues
      .filter(issue => issue.kind === PlanIssueKind.Issue)
      .filter(issue => !this.#namedIssues.value.has(issue.number))
      .toSorted(
        (left, right) =>
          PlanIssueStates[left.state].rank - PlanIssueStates[right.state].rank ||
          left.number - right.number,
      );
  }

  static #driftOf(page: PlanPage, issue: PlanGatheredIssue): null | PlanIssueDriftKind {
    const isDone = PlanRelations.#isDone(page.items);
    switch (issue.state) {
      case PlanIssueState.Closed:
      case PlanIssueState.Merged:
        return isDone ? null : PlanIssueDriftKind.ClosedWithOpenItems;
      case PlanIssueState.Open:
        return isDone ? PlanIssueDriftKind.OpenWhenDone : null;
    }
  }

  static #isDone(items: readonly PlanItem[]): boolean {
    return items.every(item => item.isChecked || item.isSuperseded);
  }

  static #isOpen(item: PlanItem): boolean {
    return !item.isChecked && !item.isSuperseded;
  }

  static #phaseOrder(left: null | string, right: null | string): number {
    if (left === null || right === null) {
      return Number(left === null) - Number(right === null);
    }
    return (
      PlanRelations.#phasePart(left, 0) - PlanRelations.#phasePart(right, 0) ||
      PlanRelations.#phasePart(left, 1) - PlanRelations.#phasePart(right, 1)
    );
  }

  static #phasePart(phaseId: string, position: number): number {
    return Number(phaseId.split('.').at(position) ?? 0);
  }

  #candidateOf(pullRequest: PlanPullRequest): readonly PlanCandidatePullRequest[] {
    const directories = this.#searchTerms.value.directoriesChangedBy(pullRequest.paths);
    const titleWords = this.#searchTerms.value.titleWordsIn(pullRequest.title);
    return directories.length === 0 && titleWords.length < PlanSharedTitleWordMinimum
      ? []
      : [{ directories, pullRequest, titleWords }];
  }

  #issuesOf(page: PlanPage): readonly PlanGatheredIssue[] {
    return (page.ownIssue === null ? page.issueNumbers : [page.ownIssue])
      .flatMap(number => this.#facts.issue(number) ?? [])
      .filter(issue => issue.kind === PlanIssueKind.Issue);
  }

  #relationOf(pullRequest: PlanPullRequest): PlanRelatedPullRequest {
    const items = this.#openItemPaths.value.flatMap(([item, paths]) =>
      paths.some(path => pullRequest.paths.some(changed => path.namesFile(changed))) ? [item] : [],
    );
    const mentioned = [...`${pullRequest.title}\n${pullRequest.body}`.matchAll(IssueReference)]
      .flatMap(match => match.slice(1, 2))
      .some(number => this.#namedIssues.value.has(Number(number)));
    const checks = {
      [PlanRelationReason.ChangesNamedFile]: items.length > 0,
      [PlanRelationReason.ChangesPlanPage]: pullRequest.paths.some(
        changed => changed === this.#plan.path || changed.startsWith(`${this.#plan.path}/`),
      ),
      [PlanRelationReason.ClosesIssue]: pullRequest.closingIssues.some(number =>
        this.#namedIssues.value.has(number),
      ),
      [PlanRelationReason.NamesIssue]: mentioned,
      [PlanRelationReason.NamesPlan]: `${pullRequest.title}\n${pullRequest.body}`.includes(
        this.#plan.path,
      ),
    } as const satisfies Record<PlanRelationReason, boolean>;
    return {
      items,
      pullRequest,
      reasons: Object.values(PlanRelationReason).filter(reason => checks[reason]),
    };
  }

  #summaryOf(page: PlanPage): PlanPageSummary {
    return {
      openIssues: this.#issuesOf(page).filter(issue => issue.state === PlanIssueState.Open),
      openItems: page.items.filter(item => PlanRelations.#isOpen(item)).length,
      page,
      pullRequests: this.#related.value.filter(
        relation =>
          relation.items.some(item => item.pagePath === page.relativePath) ||
          relation.pullRequest.paths.includes(page.path),
      ),
    };
  }

  #unfinishedDependenciesOf(page: PlanPage): readonly PlanOpenDependency[] {
    return page.dependsOn.flatMap(path => {
      const dependency = this.#plan.page(path);
      return dependency === null || PlanRelations.#isDone(dependency.items)
        ? []
        : [
            {
              openItems: dependency.items.filter(item => PlanRelations.#isOpen(item)).length,
              page: dependency,
            },
          ];
    });
  }

  public static of(options: PlanRelationsOptions): PlanRelations {
    return new PlanRelations(options);
  }

  public relatedTo(item: PlanItem): readonly PlanRelatedPullRequest[] {
    return this.#related.value.filter(relation => relation.items.includes(item));
  }
}
