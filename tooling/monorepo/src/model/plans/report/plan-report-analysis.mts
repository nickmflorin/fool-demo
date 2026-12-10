import { collapsed } from '@tooling/lib/markdown';

import type { PlanRankedNextWork, PlanReportAnalysisOptions } from './types.mts';
import type { PlanPage } from '../document/index.mts';
import type {
  PlanAnalysisCoverageIssue,
  PlanAnalysisProposedIssue,
  PlanAnalysisReorganization,
  PlanAnalysisSplit,
} from '../run/index.mts';

import {
  PlanIssueStates,
  PlanReferenceKinds,
  PlanReorganizationKind,
} from '../../../config/plans.mts';
import { Lazy } from '../../base/index.mts';
import { LineBreak } from '../constants.mts';

/**
 * Renders the sections of a plan report that an analysis verdict decides.
 */
export class PlanReportAnalysis {
  readonly #options: PlanReportAnalysisOptions;
  readonly #milestoneTitles = new Lazy(
    (): Map<number, string> =>
      new Map(
        this.#options.facts.issues.flatMap(({ milestone }) =>
          milestone === null ? [] : [[milestone.number, milestone.title] as const],
        ),
      ),
  );

  private constructor(options: PlanReportAnalysisOptions) {
    this.#options = options;
  }

  public get coverageLines(): string[] {
    const coverage = new Map(
      this.#options.verdict.coverage.map(entry => [entry.page, entry] as const),
    );
    return this.#options.plan.workPages.flatMap(page => {
      const entry = coverage.get(page.relativePath);
      if (entry === undefined || entry.issues.length === 0) {
        return [];
      }
      return [
        `### ${PlanReportAnalysis.#pageTitle(page)}`,
        '',
        ...entry.issues.flatMap(issue => this.#issueLinesOn(issue, page)),
        '',
      ];
    });
  }

  /**
   * The plan's pages with open work, those the analyst ranked first in its order and every other
   * page after them in the script's own order.
   */
  public get rankedNextWork(): PlanRankedNextWork[] {
    const ranking = new Map(
      this.#options.verdict.next.map(
        ({ page, reason }, index) => [page, { index, reason }] as const,
      ),
    );
    return this.#options.relations.nextWork
      .map(work => ({ ranked: ranking.get(work.page.relativePath), work }))
      .toSorted(
        (left, right) =>
          (left.ranked?.index ?? ranking.size) - (right.ranked?.index ?? ranking.size),
      )
      .map(({ ranked, work }) => ({ reason: ranked?.reason ?? null, work }));
  }

  public get relatedLines(): string[] {
    const reasons = new Map(
      this.#options.verdict.related.map(({ number, reason }) => [number, reason] as const),
    );
    return [
      ...this.#options.relations.candidates.issues.flatMap(({ number, state, title }) => {
        const reason = reasons.get(number);
        return reason === undefined
          ? []
          : [
              `- Issue #${number} (${PlanIssueStates[state].label}): ` +
                `${title}: ${collapsed(reason)}`,
            ];
      }),
      ...this.#options.relations.candidates.pullRequests.flatMap(({ pullRequest }) => {
        const reason = reasons.get(pullRequest.number);
        return reason === undefined
          ? []
          : [
              `- Pull request #${pullRequest.number}${pullRequest.isDraft ? ' (draft)' : ''}: ` +
                `${pullRequest.title}: ${collapsed(reason)}`,
            ];
      }),
    ];
  }

  public get reorganizationLines(): string[] {
    return this.#options.verdict.reorganization.flatMap(entry => this.#reorganizationLines(entry));
  }

  static #criteria(numbers: readonly number[]): string {
    return numbers.length === 0 ? 'none' : numbers.join(', ');
  }

  static #pageTitle(page: PlanPage): string {
    return `\`${page.relativePath}\`${page.title === null ? '' : ` ${page.title}`}`;
  }

  static #quoted(text: string): string[] {
    return text.split(LineBreak).map(line => `  > ${line}`.trimEnd());
  }

  #issueLinesOn({ items, ...issue }: PlanAnalysisCoverageIssue, page: PlanPage): string[] {
    const ids = new Set(items);
    const locations = page.items.flatMap(item =>
      ids.has(item.id) ? [`\`${item.pagePath}:${item.line}\``] : [],
    );
    return [
      `- ${this.#proposedIssueHead(issue)}, for items ${locations.join(', ')}`,
      ...PlanReportAnalysis.#quoted(issue.body),
    ];
  }

  #milestoneText(milestone: number): string {
    const title = this.#milestoneTitles.value.get(milestone);
    return title === undefined
      ? `${milestone}, which no issue of the plan carries`
      : `${milestone} (${title})`;
  }

  #proposedIssueHead({ milestone, template, title }: PlanAnalysisProposedIssue): string {
    return (
      `"${collapsed(title)}", template \`${template}\`, ` +
      `milestone ${this.#milestoneText(milestone)}`
    );
  }

  #reorganizationLines(entry: PlanAnalysisReorganization): string[] {
    switch (entry.kind) {
      case PlanReorganizationKind.Flagged:
        return [
          `### #${entry.issue}: Flagged, Not Split`,
          '',
          `- Pull request #${entry.pullRequest}: ${collapsed(entry.reason)}`,
          '',
        ];
      case PlanReorganizationKind.Split:
        return this.#splitLines(entry);
    }
  }

  #splitLines({
    issue,
    keptCriteria,
    narrowed,
    references,
    remainder,
  }: PlanAnalysisSplit): string[] {
    return [
      `### #${issue}: Split`,
      '',
      `- Narrowed to what landed, then closed: "${collapsed(narrowed.title)}", keeping ` +
        `acceptance criteria ${PlanReportAnalysis.#criteria(keptCriteria)}`,
      ...PlanReportAnalysis.#quoted(narrowed.body),
      ...remainder.flatMap(({ criteria, ...proposed }, index) => [
        `- New issue ${index + 1}: ${this.#proposedIssueHead(proposed)}, taking acceptance ` +
          `criteria ${PlanReportAnalysis.#criteria(criteria)}`,
        ...PlanReportAnalysis.#quoted(proposed.body),
      ]),
      ...references.map(
        reference =>
          `- Repoint ${PlanReferenceKinds[reference.kind].label}, on \`${reference.page}\`, ` +
          `to new issue ${reference.remainder}`,
      ),
      '',
    ];
  }

  public static of(options: PlanReportAnalysisOptions): PlanReportAnalysis {
    return new PlanReportAnalysis(options);
  }
}
