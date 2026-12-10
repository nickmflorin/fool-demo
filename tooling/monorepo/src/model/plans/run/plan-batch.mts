import { join } from 'node:path';

import type { Result } from '@tooling/lib/errors';
import { collapsed } from '@tooling/lib/markdown';

import type { PlanBatchOptions, PlanJudgeEntry, PlanReview, PlanVerdict } from './types.mts';
import type { PlanItem, PlanStatement } from '../document/index.mts';
import type { PlanLanding, PlanLandingsError } from '../facts/index.mts';

import {
  PlanBriefAttributedPathLimit,
  PlanItemState,
  PlanPathState,
  PlanPathStates,
  PlanRunFileIndexWidth,
  PlanRunStep,
  PlanRunSteps,
  PlanStatementVerdictKinds,
  PlanVerdictKind,
  PlanVerdictKinds,
} from '../../../config/plans.mts';
import { shortShaOf } from '../../github/pull-requests/index.mts';
import { PlanPath } from '../document/index.mts';

/**
 * Composes the brief for one batch of entries an agent judges or refutes, and names the brief's
 * file and the file the agent writes its output to.
 */
export class PlanBatch {
  readonly #options: PlanBatchOptions;

  private constructor(options: PlanBatchOptions) {
    this.#options = options;
  }

  public get briefFile(): string {
    return `${this.#name}${PlanRunSteps[this.#options.step].briefSuffix}`;
  }

  public get ids(): readonly string[] {
    return this.#options.entries.map(entry =>
      entry.statement === undefined ? entry.item.id : entry.statement.id,
    );
  }

  public get outputFile(): string {
    return `${this.#name}${PlanRunSteps[this.#options.step].outputSuffix}`;
  }

  get #items(): readonly PlanItem[] {
    return this.#options.entries.flatMap(entry => entry.item ?? []);
  }

  get #name(): string {
    return [
      this.#options.step,
      String(this.#options.index).padStart(PlanRunFileIndexWidth, '0'),
    ].join('-');
  }

  static #kindsJudging(state: PlanItemState): readonly PlanVerdictKind[] {
    return Object.values(PlanVerdictKind).filter(kind => PlanVerdictKinds[kind].judges === state);
  }

  static #landingLine({ commit, pullRequests }: PlanLanding): string {
    return (
      `    - \`${shortShaOf(commit.sha)}\` ${commit.date} ${commit.subject}: ` +
      (pullRequests.length === 0
        ? 'no pull request'
        : pullRequests.map(number => `#${number}`).join(', '))
    );
  }

  static #listed(values: readonly string[]): string {
    return values.map(value => `\`${value}\``).join(', ');
  }

  static #proposalLines(verdict: PlanVerdict): readonly string[] {
    return [
      `- Proposed verdict: \`${verdict.verdict}\``,
      ...verdict.evidence.map(evidence => `  - Evidence: ${collapsed(evidence)}`),
      `  - Pull requests: ${verdict.pullRequests.map(number => `#${number}`).join(', ') || 'none'}`,
      ...(verdict.landed === undefined ? [] : [`  - Landed: ${collapsed(verdict.landed)}`]),
      ...(verdict.remaining === undefined
        ? []
        : [`  - Remaining: ${collapsed(verdict.remaining)}`]),
      ...(verdict.reason === undefined ? [] : [`  - Reason: ${collapsed(verdict.reason)}`]),
    ];
  }

  static #reviewShapeLines(id: string): readonly string[] {
    const example = {
      reviews: [{ id, reason: '<why the proposed verdict does or does not hold>', refuted: true }],
    } satisfies { readonly reviews: readonly PlanReview[] };
    return [
      '```json',
      JSON.stringify(example, null, 2),
      '```',
      '',
      'Set `refuted` to `true` where the evidence does not hold at the base, ' +
        'and `false` where it does.',
      `A proposed \`${PlanVerdictKind.Partial}\` holds only where both halves hold: its landed ` +
        'part is on the base, and its remaining part is truly not there. ' +
        'Refute it where either half fails.',
    ];
  }

  #attributedLines(locations: readonly string[]): Result<readonly string[], PlanLandingsError> {
    const lines: string[] = [];
    for (const location of locations) {
      const landings = this.#options.attribution.landingsAt(location);
      if (landings.error !== undefined) {
        return { error: landings.error };
      }
      lines.push(
        `  - \`${location}\`:`,
        ...landings.data.map(landing => PlanBatch.#landingLine(landing)),
      );
    }
    return { data: lines };
  }

  #entryLines(entry: PlanJudgeEntry): Result<readonly string[], PlanLandingsError> {
    if (entry.statement !== undefined) {
      return { data: this.#statementLines(entry.statement) };
    }
    const lines = this.#itemLines(entry.item);
    if (lines.error !== undefined) {
      return lines;
    }
    const proposal = this.#options.proposals.get(entry.item.id);
    return {
      data: [...lines.data, ...(proposal === undefined ? [] : PlanBatch.#proposalLines(proposal))],
    };
  }

  #itemLines(item: PlanItem): Result<readonly string[], PlanLandingsError> {
    const attributed = item.namedPaths
      .flatMap(path => {
        const isPresent = this.#options.facts.pathState(path) === PlanPathState.Exists;
        const location = isPresent ? this.#options.facts.locationOf(path) : null;
        return location === null ? [] : [location];
      })
      .slice(0, PlanBriefAttributedPathLimit);
    const commitLines = this.#attributedLines(attributed);
    if (commitLines.error !== undefined) {
      return commitLines;
    }
    return {
      data: [
        `### \`${item.id}\``,
        '',
        `- Where: \`${item.page}:${item.line}\``,
        `- State: ${item.isChecked ? 'ticked' : 'not ticked'}`,
        `- Text: ${collapsed(item.text)}`,
        ...(item.subItems.length === 0 ? [] : ['- Sub-items:']),
        ...item.subItems.map(text => `  - ${collapsed(text)}`),
        ...(item.namedPaths.length === 0 ? [] : ['- Named paths:']),
        ...item.namedPaths.map(
          path => `  - \`${path}\`: ${PlanPathStates[this.#options.facts.pathState(path)].label}`,
        ),
        ...(attributed.length === 0 ? [] : ['- Recent commits:']),
        ...commitLines.data,
      ],
    };
  }

  #pullRequestLines(): readonly string[] {
    const paths = this.#items.flatMap(item =>
      item.namedPaths.map(named => PlanPath.of(named)).filter(path => path.isJudgeable),
    );
    const lines = this.#options.facts.pullRequests.flatMap(pullRequest => {
      const touching = pullRequest.paths.filter(changed =>
        paths.some(path => path.matches(changed)),
      );
      if (touching.length === 0) {
        return [];
      }
      return [
        `- #${pullRequest.number} (base \`${pullRequest.baseRefName}\`` +
          `${pullRequest.isDraft ? ', draft' : ''}): ${PlanBatch.#listed(touching)}`,
      ];
    });
    return lines.length === 0 ? ['None.'] : lines;
  }

  #shapeLines(): readonly string[] {
    const id = this.ids.at(0) ?? '<id>';
    const shape = {
      [PlanRunStep.Judge]: () => this.#verdictShapeLines(id),
      [PlanRunStep.Refute]: () => PlanBatch.#reviewShapeLines(id),
    } as const satisfies Record<PlanRunStep, () => readonly string[]>;
    return shape[this.#options.step]();
  }

  #statementLines(statement: PlanStatement): readonly string[] {
    return [
      `### \`${statement.id}\``,
      '',
      `- Where: \`${statement.page.path}\`, its Today section`,
      `- Statement: ${collapsed(statement.text)}`,
      `- The page has ${statement.page.items.filter(item => item.isChecked).length} ticked and ` +
        `${statement.page.items.filter(item => item.isPartlyLanded).length} partly landed items.`,
    ];
  }

  #verdictShapeLines(id: string): readonly string[] {
    const example = {
      verdicts: [
        {
          evidence: ['<what you read at the base that settles it>'],
          id,
          landed: '<what landed, for done or partial>',
          pullRequests: [1234],
          reason: '<one sentence: what replaced the item, or what is no longer true>',
          remaining: '<what is left, for partial>',
          verdict: PlanVerdictKind.Partial,
        },
      ],
    } satisfies { readonly verdicts: readonly PlanVerdict[] };
    return [
      '```json',
      JSON.stringify(example, null, 2),
      '```',
      '',
      'An unticked item takes ' +
        `${PlanBatch.#listed(PlanBatch.#kindsJudging(PlanItemState.Unticked))}.`,
      `A ticked item takes ${PlanBatch.#listed(PlanBatch.#kindsJudging(PlanItemState.Ticked))}.`,
      `A statement takes ${PlanBatch.#listed(PlanStatementVerdictKinds)}.`,
      `A \`${PlanVerdictKind.Superseded}\` or \`${PlanVerdictKind.Stale}\` verdict, a ` +
        "statement's included, needs `reason`: one sentence naming what replaced the item, or " +
        'what is no longer true. A file that leaves it out is refused.',
    ];
  }

  public static of(options: PlanBatchOptions): PlanBatch {
    return new PlanBatch(options);
  }

  public briefIn(runDirectory: string): Result<string, PlanLandingsError> {
    const entryLines: string[] = [];
    for (const entry of this.#options.entries) {
      const lines = this.#entryLines(entry);
      if (lines.error !== undefined) {
        return { error: lines.error };
      }
      entryLines.push('', ...lines.data);
    }
    return {
      data: [
        `# ${this.#name}`,
        '',
        `Base commit: \`${this.#options.facts.commitId}\` (\`${this.#options.facts.base}\`), ` +
          `facts collected ${this.#options.facts.date}.`,
        '',
        `Write the JSON below to \`${join(runDirectory, this.outputFile)}\`, one entry per id.`,
        '',
        ...this.#shapeLines(),
        '',
        '## Open Pull Requests Not Landed',
        '',
        'The work of these pull requests is not on the base, so never count it as landed.',
        '',
        ...this.#pullRequestLines(),
        '',
        '## Entries',
        ...entryLines,
        '',
      ].join('\n'),
    };
  }
}
