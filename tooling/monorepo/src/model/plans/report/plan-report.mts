import { collapsed } from '@tooling/lib/markdown';

import type {
  PlanRankedNextWork,
  PlanReportAnalysisSections,
  PlanReportOptions,
} from './types.mts';
import type { PlanItem, PlanPage } from '../document/index.mts';
import type { PlanNextWork } from '../facts/index.mts';
import type {
  PlanOutcome,
  PlanRefutedOutcome,
  PlanReportRun,
  PlanTickOutcome,
} from '../run/index.mts';

import {
  PlanIssueCoverages,
  PlanIssueDriftKinds,
  PlanIssueReasons,
  PlanIssueStates,
  PlanPartialHold,
  PlanPartialHolds,
  PlanRelationReasons,
  PlanReportItemTextLimit,
  PlanReportNextWorkLimit,
} from '../../../config/plans.mts';
import { Lazy } from '../../base/index.mts';
import { Ellipsis } from '../constants.mts';

import { PlanReportUnlinkedHeading } from './constants.mts';
import { PlanReportAnalysis } from './plan-report-analysis.mts';

/**
 * Renders the markdown report of a plan against its facts, with a run's judged outcomes where a
 * run is given and the analyst's verdict where one is given.
 */
export class PlanReport {
  readonly #options: PlanReportOptions;
  readonly #analysis = new Lazy((): null | PlanReportAnalysis => {
    const verdict = this.#options.analysis ?? null;
    return verdict === null
      ? null
      : PlanReportAnalysis.of({
          facts: this.#options.facts,
          plan: this.#options.plan,
          relations: this.#options.relations,
          verdict,
        });
  });

  private constructor(options: PlanReportOptions) {
    this.#options = options;
  }

  public get markdown(): string {
    const sections = this.#analysisSections();
    return [
      ...this.#headerLines(),
      ...PlanReport.#section('By Phase', this.#phaseTableLines()),
      ...(this.#options.run === undefined ? [] : this.#judgedLines(this.#options.run)),
      ...PlanReport.#section('Left', this.#leftLines()),
      ...PlanReport.#section('Open Pull Requests That Relate', this.#pullRequestLines()),
      ...sections.parts,
      ...PlanReport.#section('Issues No Page Names', this.#unnamedIssueLines()),
      ...sections.related,
      this.syncMarkdown,
      ...sections.issues,
      ...sections.nextWork,
      ...(this.#options.run === undefined
        ? []
        : PlanReport.#section('Gaps', this.#gapLines(this.#options.run))),
    ].join('\n');
  }

  public get syncMarkdown(): string {
    return PlanReport.#section('Status Lines and Statements to Sync', this.#syncLines()).join('\n');
  }

  static #counted(count: number, noun: string): string {
    return `${count} ${noun}${count === 1 ? '' : 's'}`;
  }

  static #itemLine(item: PlanItem, note: string): string {
    const text = collapsed(item.text);
    const cut = text.lastIndexOf(' ', PlanReportItemTextLimit);
    return (
      `- ${PlanReport.#location(item)} ` +
      (text.length <= PlanReportItemTextLimit
        ? text
        : `${text.slice(0, cut === -1 ? PlanReportItemTextLimit : cut)}${Ellipsis}`) +
      (note === '' ? '' : ` (${note})`)
    );
  }

  static #location({ line, pagePath }: PlanItem): string {
    return `\`${pagePath}:${line}\``;
  }

  static #numbers(numbers: readonly number[]): string {
    return numbers.length === 0 ? 'none' : numbers.map(number => `#${number}`).join(', ');
  }

  static #pageTitle(page: PlanPage): string {
    return `\`${page.relativePath}\`${page.title === null ? '' : ` ${page.title}`}`;
  }

  static #refutedLine({ item, reason }: PlanRefutedOutcome): string {
    return PlanReport.#itemLine(item, `refuted: ${collapsed(reason)}`);
  }

  static #section(title: string, lines: readonly string[]): readonly string[] {
    return [`## ${title}`, '', ...(lines.length === 0 ? ['None.'] : lines), ''];
  }

  static #tickLine({ item, landedPullRequests }: PlanTickOutcome): string {
    return PlanReport.#itemLine(item, `pull requests ${PlanReport.#numbers(landedPullRequests)}`);
  }

  static #unattributedLine({ item }: PlanOutcome): string {
    return PlanReport.#itemLine(item, 'no pull request named');
  }

  #analysisSections(): PlanReportAnalysisSections {
    const analysis = this.#analysis.value;
    if (analysis === null) {
      return {
        issues: PlanReport.#section('Issues to File', this.#proposedIssueLines()),
        nextWork: PlanReport.#section(
          'Next Work',
          this.#nextWorkLines(
            this.#options.relations.nextWork.map(work => ({ reason: null, work })),
          ),
        ),
        parts: PlanReport.#section('Parts With No Open Issue', this.#uncoveredLines()),
        related: PlanReport.#section(PlanReportUnlinkedHeading, [
          ...this.#candidateGapLines(),
          '- No analysis was run, so no candidate was judged: ' +
            `${PlanReport.#counted(this.#candidateCount(), 'candidate')} went without a judgment.`,
        ]),
      };
    }
    return {
      issues: PlanReport.#section('Issues to Reorganize', analysis.reorganizationLines),
      nextWork: PlanReport.#section('Next Work', this.#nextWorkLines(analysis.rankedNextWork)),
      parts: PlanReport.#section('Open Items No Open Issue Covers', analysis.coverageLines),
      related: PlanReport.#section(PlanReportUnlinkedHeading, [
        ...this.#candidateGapLines(),
        ...analysis.relatedLines,
      ]),
    };
  }

  #candidateCount(): number {
    return (
      this.#options.relations.candidates.issues.length +
      this.#options.relations.candidates.pullRequests.length
    );
  }

  #candidateGapLines(): string[] {
    return [
      ...(this.#options.relations.candidates.droppedCandidateCount === 0
        ? []
        : [
            '- The candidate pool was capped: ' +
              `${PlanReport.#counted(
                this.#options.relations.candidates.droppedCandidateCount,
                'candidate',
              )} left out and not judged.`,
          ]),
      ...(this.#options.relations.candidates.droppedSearchTermCount === 0
        ? []
        : [
            '- The issue search was capped: ' +
              `${PlanReport.#counted(
                this.#options.relations.candidates.droppedSearchTermCount,
                'search term',
              )} of the plan left out.`,
          ]),
      ...(this.#options.relations.candidates.isIssueSearchTruncated
        ? [
            '- The issue search was truncated: a query had results past its first page, which ' +
              'is the only page read.',
          ]
        : []),
    ];
  }

  #gapLines({ batches, missingFiles, refusedFiles, verdicts }: PlanReportRun): readonly string[] {
    return [
      ...missingFiles.map(file => `- No verdict file: \`${file}\``),
      ...refusedFiles.map(
        ({ detail, file }) => `- Refused verdict file: \`${file}\`: ${collapsed(detail)}`,
      ),
      ...verdicts.unknownIds.map(id => `- Unknown id: \`${id}\``),
      ...verdicts.mismatched.map(
        ({ item, verdict }) =>
          `- Mismatched: ${PlanReport.#location(item)} is ${item.state} and was judged ` +
          `\`${verdict.verdict}\``,
      ),
      ...verdicts.notJudged(batches.judgedIds).map(id => `- Not judged: ${this.#referenceTo(id)}`),
    ];
  }

  #headerLines(): string[] {
    const { workItems } = this.#options.plan;
    const counts = [
      PlanReport.#counted(workItems.length, 'item'),
      `${workItems.filter(item => item.isChecked).length} ticked`,
      `${workItems.filter(item => item.isPartlyLanded).length} partly landed`,
      `${workItems.filter(item => item.isSuperseded).length} superseded`,
      `${workItems.filter(item => !item.isChecked && !item.isSuperseded).length} open`,
    ];
    return [
      `# Plan Report: \`${this.#options.plan.path}\``,
      '',
      `Base \`${this.#options.facts.commitId}\` (\`${this.#options.facts.base}\`), ` +
        `collected ${this.#options.facts.date}.`,
      '',
      `${counts.join(', ')}.`,
      '',
      ...(this.#options.isFullDepth
        ? []
        : [
            "Quick run: the plan's checkboxes are trusted, so no unticked item was judged " +
              'against the code.',
            '',
          ]),
      ...(this.#analysis.value === null
        ? [
            'No analysis was run, so no candidate was judged, the parts with no open issue are ' +
              "the script's own, and next work keeps the script's sort.",
            '',
          ]
        : []),
      "Nothing in this report is written to GitHub without the developer's word.",
      '',
    ];
  }

  #judgedLines({ outcomes }: PlanReportRun): readonly string[] {
    return [
      ...PlanReport.#section('Done but Unticked', [
        ...outcomes.ticks.map(outcome => PlanReport.#tickLine(outcome)),
        ...outcomes.refutedTicks.flatMap(outcome =>
          outcome.item.isChecked ? [] : [PlanReport.#refutedLine(outcome)],
        ),
        ...outcomes.unreviewedTicks.flatMap(({ item, verdict }) =>
          item.isChecked
            ? []
            : [
                PlanReport.#itemLine(
                  item,
                  `unreviewed, pull requests ${PlanReport.#numbers(verdict.pullRequests)}`,
                ),
              ],
        ),
        ...outcomes.unattributedTicks.map(outcome => PlanReport.#unattributedLine(outcome)),
        ...outcomes.unlandedTicks.map(({ item }) =>
          PlanReport.#itemLine(
            item,
            `not ticked: ${PlanPartialHolds[PlanPartialHold.Unlanded].description}`,
          ),
        ),
      ]),
      ...PlanReport.#section('Ticked but No Longer True', [
        ...outcomes.stale.map(({ item, verdict }) =>
          PlanReport.#itemLine(item, collapsed(verdict.evidence.join(' '))),
        ),
        ...outcomes.refutedTicks.flatMap(outcome =>
          outcome.item.isChecked ? [PlanReport.#refutedLine(outcome)] : [],
        ),
        ...outcomes.unreviewedTicks.flatMap(({ item }) =>
          item.isChecked ? [PlanReport.#itemLine(item, 'unreviewed')] : [],
        ),
      ]),
      ...PlanReport.#section('Partly Done', [
        ...outcomes.partials.map(({ item, landed, landedPullRequests, remaining }) =>
          PlanReport.#itemLine(
            item,
            [
              `to be split: pull requests ${PlanReport.#numbers(landedPullRequests)}`,
              `landed: ${collapsed(landed)}`,
              `remaining: ${collapsed(remaining)}`,
            ].join('; '),
          ),
        ),
        ...outcomes.refutedPartials.map(({ item, reason }) =>
          PlanReport.#itemLine(item, `not split, refuted: ${collapsed(reason)}`),
        ),
        ...outcomes.heldPartials.map(({ hold, item }) =>
          PlanReport.#itemLine(item, `not split: ${PlanPartialHolds[hold].description}`),
        ),
        ...outcomes.unattributedPartials.map(outcome => PlanReport.#unattributedLine(outcome)),
      ]),
    ];
  }

  #leftLines(): readonly string[] {
    const done = new Set(this.#options.run?.outcomes.ticks.map(({ item }) => item.id) ?? []);
    return this.#options.plan.workPages.flatMap(page => {
      const left = page.items.filter(
        item => !item.isChecked && !item.isSuperseded && !done.has(item.id),
      );
      if (left.length === 0) {
        return [];
      }
      return [
        `### ${PlanReport.#pageTitle(page)}`,
        '',
        ...left.map(item => {
          const related = this.#options.relations
            .relatedTo(item)
            .map(
              ({ pullRequest }) => `#${pullRequest.number}${pullRequest.isDraft ? ' draft' : ''}`,
            );
          return PlanReport.#itemLine(
            item,
            related.length === 0 ? '' : `open pull requests ${related.join(', ')}`,
          );
        }),
        '',
      ];
    });
  }

  #nextWorkLine({
    openIssues,
    openItems,
    page,
    pullRequests,
    unfinishedDependencies,
  }: PlanNextWork): string {
    const waiting = unfinishedDependencies.map(
      dependency =>
        `\`${dependency.page.relativePath}\` ` +
        `(${PlanReport.#counted(dependency.openItems, 'open item')})`,
    );
    return [
      `- ${PlanReport.#pageTitle(page)}: ` +
        (page.phaseId === null ? '' : `phase ${page.phaseId}, `) +
        PlanReport.#counted(openItems, 'open item'),
      openIssues.length === 0
        ? 'no open issue'
        : `open issues ${PlanReport.#numbers(openIssues.map(({ number }) => number))}`,
      waiting.length === 0 ? 'ready' : `waits on ${waiting.join(' and ')}`,
      `${PlanReport.#counted(pullRequests.length, 'open pull request')} already touching it`,
    ].join(', ');
  }

  #nextWorkLines(ranked: readonly PlanRankedNextWork[]): string[] {
    const hidden = ranked.length - PlanReportNextWorkLimit;
    return [
      ...ranked
        .slice(0, PlanReportNextWorkLimit)
        .flatMap(({ reason, work }) => [
          this.#nextWorkLine(work),
          ...(reason === null ? [] : [`  - ${collapsed(reason)}`]),
        ]),
      ...(hidden > 0 ? [`- And ${PlanReport.#counted(hidden, 'more page')}.`] : []),
    ];
  }

  #phaseTableLines(): readonly string[] {
    const rows = this.#options.relations.pageSummaries.map(
      ({ openIssues, openItems, page, pullRequests }) => {
        const cells = [
          page.phaseId ?? '-',
          `\`${page.relativePath}\``,
          openItems,
          page.items.filter(item => item.isPartlyLanded).length,
          page.tickedItems.length,
          PlanReport.#numbers(openIssues.map(({ number }) => number)),
          pullRequests.length,
        ];
        return `| ${cells.join(' | ')} |`;
      },
    );
    return rows.length === 0
      ? []
      : [
          '| Phase | Page | Open | Partly landed | Ticked | Open issues | Open pull requests |',
          '| --- | --- | --- | --- | --- | --- | --- |',
          ...rows,
        ];
  }

  #proposedIssueLines(): readonly string[] {
    return this.#options.relations.partsWithoutOpenIssue.map(
      ({ issues, page }) =>
        `- "${page.title ?? page.relativePath}", for \`${page.relativePath}\`` +
        (issues.length === 0
          ? ''
          : `, after ${PlanReport.#numbers(issues.map(({ number }) => number))}`),
    );
  }

  #pullRequestLines(): readonly string[] {
    return this.#options.relations.relatedPullRequests.map(
      ({ items, pullRequest, reasons }) =>
        `- #${pullRequest.number} ${pullRequest.title} ` +
        `(${pullRequest.isDraft ? 'draft, ' : ''}base \`${pullRequest.baseRefName}\`): ` +
        `${reasons.map(reason => PlanRelationReasons[reason].label).join('; ')}; ` +
        PlanReport.#counted(items.length, 'item') +
        (items.length === 0 ? '' : `: ${items.map(item => PlanReport.#location(item)).join(', ')}`),
    );
  }

  #referenceTo(id: string): string {
    const item = this.#options.plan.item(id);
    if (item !== null) {
      return PlanReport.#location(item);
    }
    const statement = this.#options.plan.statement(id);
    return statement === null
      ? `\`${id}\``
      : `the Today statement of \`${statement.page.relativePath}\``;
  }

  #syncLines(): readonly string[] {
    return [
      ...this.#options.plan.statusDrift.map(
        ({ derived, isRewritable, row }) =>
          `- Phase ${row.phaseId} (\`${row.pagePath}\`, index line ${row.line}): states ` +
          `"${row.status}", derives "${derived}" (${isRewritable ? 'rewritable' : 'by hand'})`,
      ),
      ...(this.#options.run?.outcomes.staleStatements ?? []).map(
        ({ statement, verdict }) =>
          `- \`${statement.page.relativePath}\`: the Today statement no longer holds: ` +
          collapsed(verdict.evidence.join(' ')),
      ),
      ...this.#options.relations.issueDrift.map(
        ({ issue, kind, page }) =>
          `- #${issue.number} ${issue.title} for \`${page.relativePath}\`: ` +
          PlanIssueDriftKinds[kind].label,
      ),
    ];
  }

  #uncoveredLines(): readonly string[] {
    return this.#options.relations.partsWithoutOpenIssue.map(
      ({ coverage, issues, page }) =>
        `- ${PlanReport.#pageTitle(page)}: ${PlanIssueCoverages[coverage].label}` +
        (issues.length === 0
          ? ''
          : ` (${PlanReport.#numbers(issues.map(({ number }) => number))})`),
    );
  }

  #unnamedIssueLines(): readonly string[] {
    return this.#options.relations.unnamedIssues.map(
      ({ number, reasons, state, title }) =>
        `- #${number} ${title} (${PlanIssueStates[state].label}): ` +
        reasons.map(reason => PlanIssueReasons[reason].label).join('; '),
    );
  }

  public static of(options: PlanReportOptions): PlanReport {
    return new PlanReport(options);
  }
}
