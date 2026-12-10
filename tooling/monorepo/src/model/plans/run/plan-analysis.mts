import { join } from 'node:path';

import type { Result } from '@tooling/lib/errors';
import { collapsed, withoutFencedLines } from '@tooling/lib/markdown';
import { parseJson } from '@tooling/lib/parse-json';

import type {
  PlanAnalysisCoverage,
  PlanAnalysisIssue,
  PlanAnalysisOptions,
  PlanAnalysisPath,
  PlanAnalysisRefusal,
  PlanAnalysisReorganization,
  PlanAnalysisVerdict,
  PlanRunFileReader,
} from './types.mts';
import type { PlanRelationReason } from '../../../config/plans.mts';
import type { PlanItem, PlanPage } from '../document/index.mts';
import type { PlanPullRequest } from '../facts/index.mts';

import {
  PlanAnalysisBriefFile,
  PlanAnalysisCandidateBodyLimit,
  PlanAnalysisOutputFile,
  PlanIssueKind,
  PlanIssueState,
  PlanIssueStates,
  PlanRelationReasons,
  PlanReorganizationKind,
} from '../../../config/plans.mts';
import { Lazy } from '../../base/index.mts';
import { findingsOf } from '../../rules/review-engine.mts';
import { Ellipsis, LineBreak } from '../constants.mts';
import { CheckboxLine, HeadingLine } from '../document/index.mts';
import { PlanRelations } from '../facts/index.mts';

import {
  AcceptanceHeading,
  PlanAnalysisReferenceChecks,
  PlanAnalysisShapeLines,
  PlanAnalysisSplitChecks,
} from './constants.mts';
import { PlanAnalysisError } from './errors.mts';
import { PlanAnalysisFileSchema } from './schemas.mts';

/**
 * Composes the analyst's brief for a plan, and validates the verdict the analyst writes back
 * against what the brief lists.
 */
export class PlanAnalysis {
  readonly #options: PlanAnalysisOptions;
  readonly #relations = new Lazy(
    (): PlanRelations => PlanRelations.of({ facts: this.#options.facts, plan: this.#options.plan }),
  );
  readonly #candidateNumbers = new Lazy(
    (): Set<number> =>
      new Set([
        ...this.#relations.value.candidates.issues.map(issue => issue.number),
        ...this.#relations.value.candidates.pullRequests.map(
          ({ pullRequest }) => pullRequest.number,
        ),
      ]),
  );
  readonly #openIssues = new Lazy((): PlanAnalysisIssue[] =>
    this.#options.facts.issues
      .filter(issue => issue.kind === PlanIssueKind.Issue)
      .filter(issue => issue.state === PlanIssueState.Open)
      .map(issue => ({
        closers: this.#options.facts.pullRequests.flatMap(pullRequest =>
          pullRequest.closingIssues.includes(issue.number) ? [pullRequest.number] : [],
        ),
        criteria: PlanAnalysis.#criteriaIn(issue.body),
        issue,
      })),
  );
  readonly #openIssueByNumber = new Lazy(
    (): Map<number, PlanAnalysisIssue> =>
      new Map(this.#openIssues.value.map(analysed => [analysed.issue.number, analysed])),
  );
  readonly #pages = new Lazy((): PlanPage[] =>
    this.#options.plan.workPages.filter(page =>
      page.items.some(item => PlanAnalysis.#isOpen(item)),
    ),
  );
  readonly #openItemIds = new Lazy(
    (): Map<string, Set<string>> =>
      new Map(
        this.#pages.value.map(page => [
          page.relativePath,
          new Set(page.items.flatMap(item => (PlanAnalysis.#isOpen(item) ? [item.id] : []))),
        ]),
      ),
  );
  readonly #partialLines = new Lazy((): string[] => {
    if (this.#options.outcomes === undefined) {
      return [
        'No item was judged in this run, so the checkboxes are trusted and no item is known to ' +
          'be partly done, which a sync would split.',
      ];
    }
    return this.#options.outcomes.partials.map(
      ({ item, verdict }) =>
        `- \`${item.id}\` (\`${item.pagePath}:${item.line}\`): ` +
        `landed ${collapsed(verdict.landed ?? 'unstated')}; ` +
        `remaining ${collapsed(verdict.remaining ?? 'unstated')}; ` +
        `pull requests ${PlanAnalysis.#numbers(verdict.pullRequests)}; a sync will split it`,
    );
  });
  readonly #planPages = new Lazy(
    (): Set<string> => new Set(this.#options.plan.pages.map(page => page.relativePath)),
  );
  readonly #reasons = new Lazy(
    (): Map<number, readonly PlanRelationReason[]> =>
      new Map(
        this.#relations.value.relatedPullRequests.map(({ pullRequest, reasons }) => [
          pullRequest.number,
          reasons,
        ]),
      ),
  );
  readonly #pullRequests = new Lazy((): PlanPullRequest[] => {
    const linked = new Set(this.#options.facts.issues.map(issue => issue.number));
    return this.#options.facts.pullRequests.filter(
      pullRequest =>
        this.#reasons.value.has(pullRequest.number) ||
        pullRequest.closingIssues.some(number => linked.has(number)),
    );
  });
  readonly #pullRequestNumbers = new Lazy(
    (): Set<number> =>
      new Set([
        ...this.#pullRequests.value.map(pullRequest => pullRequest.number),
        ...this.#relations.value.candidates.pullRequests.map(
          ({ pullRequest }) => pullRequest.number,
        ),
      ]),
  );
  readonly #schema = new Lazy(() =>
    PlanAnalysisFileSchema.superRefine((verdict, context) => {
      this.#refusalsOf(verdict).forEach(({ message, path }) => {
        context.addIssue({ code: 'custom', message, path });
      });
    }),
  );

  private constructor(options: PlanAnalysisOptions) {
    this.#options = options;
  }

  public get briefFile(): typeof PlanAnalysisBriefFile {
    return PlanAnalysisBriefFile;
  }

  public get outputFile(): typeof PlanAnalysisOutputFile {
    return PlanAnalysisOutputFile;
  }

  /**
   * The brief's lines for the items judged partly done, or a line saying no item was judged in the
   * run.
   */
  public get partialLines(): string[] {
    return this.#partialLines.value;
  }

  static #criteriaBelow(lines: readonly string[], level: number): string[] {
    const end = lines.findIndex(line => {
      const marks = HeadingLine.exec(line)?.at(1);
      return marks !== undefined && marks.length <= level;
    });
    return lines.slice(0, end === -1 ? lines.length : end).flatMap(line => {
      const text = CheckboxLine.exec(line)?.at(4);
      return text === undefined ? [] : [collapsed(text)];
    });
  }

  static #criteriaIn(body: string): string[] {
    const lines = withoutFencedLines(body, { fill: 'empty' }).split(LineBreak);
    return lines.flatMap((line, index) => {
      const heading = HeadingLine.exec(line);
      if (heading === null) {
        return [];
      }
      return AcceptanceHeading.test(heading[2])
        ? PlanAnalysis.#criteriaBelow(lines.slice(index + 1), heading[1].length)
        : [];
    });
  }

  static #excerpt(body: string): string[] {
    const text = collapsed(body);
    if (text === '') {
      return [];
    }
    const shown =
      text.length <= PlanAnalysisCandidateBodyLimit
        ? text
        : `${text.slice(0, PlanAnalysisCandidateBodyLimit)}${Ellipsis}`;
    return [`  - Body: ${shown}`];
  }

  static #failure(detail: string, cause: Error): { readonly error: PlanAnalysisError } {
    return { error: new PlanAnalysisError({ cause, detail }) };
  }

  static #isOpen(item: PlanItem): boolean {
    return !item.isChecked && !item.isSuperseded;
  }

  static #issueLines({ closers, criteria, issue }: PlanAnalysisIssue): string[] {
    return [
      `### #${issue.number}: ${issue.title}`,
      '',
      `- Milestone: ${
        issue.milestone === null ? 'none' : `${issue.milestone.number} (${issue.milestone.title})`
      }`,
      `- Open pull requests set to close it: ${PlanAnalysis.#numbers(closers)}`,
      ...(criteria.length === 0
        ? [
            '- Acceptance criteria: none, since its body has no task-list items under an ' +
              'acceptance heading.',
          ]
        : ['- Acceptance criteria:', ...criteria.map((text, index) => `  ${index + 1}. ${text}`)]),
      '- Body:',
      '',
      ...PlanAnalysis.#quoted(issue.body),
      '',
    ];
  }

  static #numbers(numbers: readonly number[]): string {
    return numbers.length === 0 ? 'none' : numbers.map(number => `#${number}`).join(', ');
  }

  static #pageLines(page: PlanPage): string[] {
    return [
      `### \`${page.relativePath}\`${page.title === null ? '' : `: ${page.title}`}`,
      '',
      `- Own issue: ${page.ownIssue === null ? 'none' : `#${page.ownIssue}`}`,
      `- Issues it names: ${PlanAnalysis.#numbers(page.issueNumbers)}`,
      '- Open items:',
      ...page.items.flatMap(item =>
        PlanAnalysis.#isOpen(item)
          ? [
              `  - \`${item.id}\` (line ${item.line}): ${collapsed(item.text)}`,
              ...item.subItems.map(text => `    - ${collapsed(text)}`),
            ]
          : [],
      ),
      '',
    ];
  }

  static #quoted(text: string): string[] {
    return text.split(LineBreak).map(line => `> ${line}`.trimEnd());
  }

  static #section(heading: string, lines: readonly string[]): string[] {
    return ['', `## ${heading}`, '', ...(lines.length === 0 ? ['None.'] : lines)];
  }

  #candidateLines(): string[] {
    const candidates = this.#relations.value.candidates;
    return [
      ...(candidates.droppedCandidateCount === 0
        ? []
        : [
            `- The pool was capped, and ${candidates.droppedCandidateCount} more ` +
              `${candidates.droppedCandidateCount === 1 ? 'candidate was' : 'candidates were'} ` +
              'left out.',
          ]),
      ...(candidates.droppedSearchTermCount === 0
        ? []
        : [
            `- ${candidates.droppedSearchTermCount} of the plan's search terms ` +
              `${candidates.droppedSearchTermCount === 1 ? 'was' : 'were'} left out of the issue ` +
              'search.',
          ]),
      ...(candidates.isIssueSearchTruncated
        ? ['- An issue search had results past its first page, which is the only page read.']
        : []),
      ...candidates.issues.flatMap(issue => [
        `- Issue #${issue.number} (${PlanIssueStates[issue.state].label}): ${issue.title}`,
        ...PlanAnalysis.#excerpt(issue.body),
      ]),
      ...candidates.pullRequests.flatMap(({ directories, pullRequest, titleWords }) => [
        `- Pull request #${pullRequest.number}${pullRequest.isDraft ? ' (draft)' : ''}: ` +
          pullRequest.title,
        `  - Plan directories it changes: ${
          directories.length === 0
            ? 'none'
            : directories.map(directory => `\`${directory}\``).join(', ')
        }`,
        `  - Phase title words it shares: ${
          titleWords.length === 0 ? 'none' : titleWords.join(', ')
        }`,
        ...PlanAnalysis.#excerpt(pullRequest.body),
      ]),
    ];
  }

  #coverageRefusals(coverage: readonly PlanAnalysisCoverage[]): PlanAnalysisRefusal[] {
    const placed = new Set<string>();
    return coverage.flatMap(({ issues, page }, coverageIndex) => {
      const ids = this.#openItemIds.value.get(page);
      if (ids === undefined) {
        return [
          {
            message: `\`${page}\` is not a page the brief lists`,
            path: ['coverage', coverageIndex, 'page'],
          },
        ];
      }
      return issues.flatMap(({ items }, issueIndex) => {
        const refusals = items.flatMap((id, itemIndex) => {
          const path = ['coverage', coverageIndex, 'issues', issueIndex, 'items', itemIndex];
          if (!ids.has(id)) {
            return [
              { message: `\`${id}\` is not an open item of \`${page}\` the brief lists`, path },
            ];
          }
          return placed.has(id)
            ? [{ message: `\`${id}\` is already in an earlier proposed issue`, path }]
            : [];
        });
        items.forEach(id => placed.add(id));
        return refusals;
      });
    });
  }

  #linkedLines(): string[] {
    return this.#options.facts.issues.flatMap(issue =>
      this.#openIssueByNumber.value.has(issue.number)
        ? []
        : [
            `- #${issue.number} (${issue.kind}, ${PlanIssueStates[issue.state].label}): ` +
              issue.title,
          ],
    );
  }

  #milestoneLines(): string[] {
    return Array.from(
      new Map(
        this.#options.facts.issues.flatMap(issue =>
          issue.milestone === null
            ? []
            : [[issue.milestone.number, issue.milestone.title] as const],
        ),
      ),
      ([number, title]) => `- ${number}: ${title}`,
    );
  }

  #pullRequestLines(pullRequest: PlanPullRequest): string[] {
    const reasons = this.#reasons.value.get(pullRequest.number) ?? [];
    return [
      `### #${pullRequest.number}: ${pullRequest.title}`,
      '',
      `- Base: \`${pullRequest.baseRefName}\`${pullRequest.isDraft ? ', draft' : ''}`,
      `- Set to close: ${PlanAnalysis.#numbers(pullRequest.closingIssues)}`,
      `- Relates because: ${
        reasons.length === 0
          ? 'it is set to close an issue the plan links'
          : reasons.map(reason => PlanRelationReasons[reason].label).join('; ')
      }`,
      '- Body:',
      '',
      ...PlanAnalysis.#quoted(pullRequest.body),
      '',
    ];
  }

  #refusalsOf({
    coverage,
    next,
    related,
    reorganization,
  }: PlanAnalysisVerdict): PlanAnalysisRefusal[] {
    return [
      ...related.flatMap(({ number }, index) =>
        this.#candidateNumbers.value.has(number)
          ? []
          : [
              {
                message: `#${number} is not a candidate the brief lists`,
                path: ['related', index, 'number'],
              },
            ],
      ),
      ...this.#coverageRefusals(coverage),
      ...this.#reorganizationListRefusals(reorganization),
      ...next.flatMap(({ page }, index) =>
        this.#openItemIds.value.has(page)
          ? []
          : [
              {
                message: `\`${page}\` is not a page the brief lists`,
                path: ['next', index, 'page'],
              },
            ],
      ),
    ];
  }

  #reorganizationListRefusals(
    reorganization: readonly PlanAnalysisReorganization[],
  ): PlanAnalysisRefusal[] {
    const reorganized = new Set<number>();
    return reorganization.flatMap((entry, index) => {
      if (reorganized.has(entry.issue)) {
        return [
          {
            message: `#${entry.issue} is already reorganized by an earlier entry`,
            path: ['reorganization', index, 'issue'],
          },
        ];
      }
      reorganized.add(entry.issue);
      return this.#reorganizationRefusals(entry, ['reorganization', index]);
    });
  }

  #reorganizationRefusals(
    entry: PlanAnalysisReorganization,
    path: PlanAnalysisPath,
  ): PlanAnalysisRefusal[] {
    const analysed = this.#openIssueByNumber.value.get(entry.issue);
    if (analysed === undefined) {
      return [
        {
          message: `#${entry.issue} is not an open issue the brief lists`,
          path: [...path, 'issue'],
        },
      ];
    }
    switch (entry.kind) {
      case PlanReorganizationKind.Flagged:
        return this.#pullRequestNumbers.value.has(entry.pullRequest)
          ? []
          : [
              {
                message: `#${entry.pullRequest} is not an open pull request the brief lists`,
                path: [...path, 'pullRequest'],
              },
            ];
      case PlanReorganizationKind.Split:
        return [
          ...findingsOf(PlanAnalysisSplitChecks, {
            analysed,
            path,
            placed: new Set([
              ...entry.keptCriteria,
              ...entry.remainder.flatMap(issue => issue.criteria),
            ]),
          }),
          ...entry.references.flatMap((reference, index) =>
            findingsOf(PlanAnalysisReferenceChecks, {
              pages: this.#planPages.value,
              path: [...path, 'references', index],
              reference,
              split: entry,
            }),
          ),
        ];
    }
  }

  public static of(options: PlanAnalysisOptions): PlanAnalysis {
    return new PlanAnalysis(options);
  }

  public briefIn(runDirectory: string): string {
    return [
      '# Plan Analysis',
      '',
      `Plan: \`${this.#options.plan.path}\`. Base commit: \`${this.#options.facts.commitId}\` ` +
        `(\`${this.#options.facts.base}\`), facts collected ${this.#options.facts.date}.`,
      '',
      `Write the JSON below to \`${join(runDirectory, PlanAnalysisOutputFile)}\`. Every item ` +
        'id, page and issue or pull request number it gives must be one this brief lists, or ' +
        'the file is refused.',
      '',
      ...PlanAnalysisShapeLines,
      ...PlanAnalysis.#section(
        'Pages With Open Items',
        this.#pages.value.flatMap(page => PlanAnalysis.#pageLines(page)),
      ),
      ...PlanAnalysis.#section('Partly Done Items', this.partialLines),
      ...PlanAnalysis.#section(
        'Open Issues',
        this.#openIssues.value.flatMap(analysed => PlanAnalysis.#issueLines(analysed)),
      ),
      ...PlanAnalysis.#section(
        'Other Issues and Pull Requests the Plan Links',
        this.#linkedLines(),
      ),
      ...PlanAnalysis.#section(
        'Open Pull Requests',
        this.#pullRequests.value.flatMap(pullRequest => this.#pullRequestLines(pullRequest)),
      ),
      ...PlanAnalysis.#section('Candidates', this.#candidateLines()),
      ...PlanAnalysis.#section('Milestones', this.#milestoneLines()),
      '',
    ].join('\n');
  }

  public verdictFrom(
    readFile: PlanRunFileReader,
  ): Result<null | PlanAnalysisVerdict, PlanAnalysisError> {
    const text = readFile(PlanAnalysisOutputFile);
    if (text === null) {
      return { data: null };
    }
    const json = parseJson(text);
    if (json.error !== undefined) {
      return PlanAnalysis.#failure(json.error.message, json.error);
    }
    const parsed = this.#schema.value.safeParse(json.data);
    return parsed.success
      ? { data: parsed.data }
      : PlanAnalysis.#failure(parsed.error.message, parsed.error);
  }
}
