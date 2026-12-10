import { collapsed } from '@tooling/lib/markdown';

import type {
  PlanEdit,
  PlanIndexSpan,
  PlanLandingNote,
  PlanSubItemStatement,
  PlanSyncOptions,
} from './types.mts';
import type { Plan, PlanPage, PlanStatusDrift } from '../document/index.mts';
import type { PlanOutcome, PlanSplitOutcome, PlanTickOutcome } from '../run/index.mts';

import { PlanVerdictKinds } from '../../../config/plans.mts';
import { SectionStructureCeilings } from '../../../config/section-structure.mts';
import { Lazy } from '../../base/index.mts';
import {
  PartlyLandedSubItem,
  PhaseIndexPage,
  PlanItem,
  TableCellDivider,
} from '../document/index.mts';

import {
  CellPipe,
  OpenCheckbox,
  SplitSubItem,
  TickedCheckbox,
  TrailingPeriods,
} from './constants.mts';

/**
 * Applies a run's confirmed outcomes to a plan as edits to its pages and its phase statuses,
 * skipping each item whose state differs from the state it was judged in.
 *
 * An item already split from its own text, or already marked superseded or no longer holding under
 * any date, is left as it is.
 */
export class PlanSync {
  readonly #options: PlanSyncOptions;
  readonly #edits = new Lazy((): readonly PlanEdit[] => [
    ...this.#options.outcomes.ticks.map(outcome => this.#tickOf(outcome)),
    ...this.#options.outcomes.partials.map(outcome => this.#splitOf(outcome)),
    ...this.#options.outcomes.superseded.map(outcome =>
      PlanSync.#subItemEditOf(outcome, {
        details: [outcome.verdict.reason],
        head: `(${this.#options.date}) Superseded`,
        isMarked: item => item.isSuperseded,
      }),
    ),
    ...this.#options.outcomes.stale.map(outcome =>
      PlanSync.#subItemEditOf(outcome, {
        details: [outcome.verdict.reason],
        head: `(${this.#options.date}) No longer holds`,
        isMarked: item => item.isNoLongerHolding,
      }),
    ),
  ]);
  readonly #editsByApplicability = new Lazy(() =>
    Map.groupBy(
      this.#edits.value,
      edit => this.#options.plan.item(edit.item.id)?.state === edit.judgedState,
    ),
  );
  readonly #revised = new Lazy((): Plan => {
    const editsByPage = Map.groupBy(
      this.#editsByApplicability.value.get(true) ?? [],
      edit => edit.item.pagePath,
    );
    const edited = this.#options.plan.revised(
      new Map(
        this.#options.plan.pages.flatMap(page => {
          const edits = editsByPage.get(page.relativePath);
          return edits === undefined
            ? []
            : [[page.relativePath, PlanSync.#editedText(page, edits)]];
        }),
      ),
    );
    const index = edited.page(PhaseIndexPage);
    const drift = edited.statusDrift.filter(row => row.isRewritable);
    return index === null || drift.length === 0
      ? edited
      : edited.revised(new Map([[PhaseIndexPage, PlanSync.#statusesRewritten(index, drift)]]));
  });

  private constructor(options: PlanSyncOptions) {
    this.#options = options;
  }

  public get changes(): ReadonlyMap<string, string> {
    return new Map(
      this.revised.pages.flatMap(page =>
        page.text === this.#options.plan.page(page.relativePath)?.text
          ? []
          : [[page.path, page.text]],
      ),
    );
  }

  public get revised(): Plan {
    return this.#revised.value;
  }

  public get skippedItems(): readonly PlanItem[] {
    return (this.#editsByApplicability.value.get(false) ?? []).map(edit => edit.item);
  }

  static #cellRewritten(line: string, drift: PlanStatusDrift): string {
    const position = drift.row.statusColumn + 1;
    return line
      .split(TableCellDivider)
      .map((segment, index) =>
        index === position ? ` ${drift.derived.padEnd(Math.max(segment.length - 2, 0))} ` : segment,
      )
      .join(CellPipe);
  }

  static #editedText(page: PlanPage, edits: readonly PlanEdit[]): string {
    return edits
      .toSorted((left, right) => right.item.line - left.item.line)
      .reduce((text, edit) => {
        const current = page.revised(text).items.find(item => item.id === edit.item.id);
        /* istanbul ignore next -- Only applicable edits arrive, applied from the last line up, so
           each edit's item is still on the page under its id when the edit runs. */
        if (current === undefined) {
          throw new Error(`Plan item ${edit.item.id} is missing from ${page.path} mid-sync.`);
        }
        return edit.apply(text.split('\n'), current).join('\n');
      }, page.text);
  }

  static #indexesOf({ from, to }: PlanIndexSpan): number[] {
    return Array.from({ length: to - from }, (_, offset) => from + offset);
  }

  static #noted(line: string, { note, sentenceCount }: PlanLandingNote): string {
    const trimmed = line.trimEnd();
    return sentenceCount >= SectionStructureCeilings.itemSentences && trimmed.endsWith('.')
      ? `${trimmed.slice(0, -1)} ${note}.`
      : `${trimmed} ${note}`;
  }

  static #pullRequestsOf(pullRequests: readonly number[]): string {
    const numbers = [...new Set(pullRequests)]
      .toSorted((left, right) => left - right)
      .map(number => `#${number}`);
    return [numbers.slice(0, -1).join(', '), ...numbers.slice(-1)].filter(Boolean).join(' and ');
  }

  static #statementOf(head: string, details: readonly (string | undefined)[]): string {
    const sentences = details.flatMap(detail => {
      const trimmed = collapsed(detail ?? '').replace(TrailingPeriods, '');
      return trimmed === '' ? [] : [`${trimmed}.`];
    });
    return sentences.length === 0 ? `${head}.` : `${head}: ${sentences.join(' ')}`;
  }

  static #statusesRewritten(index: PlanPage, drift: readonly PlanStatusDrift[]): string {
    const driftByLine = new Map(drift.map(row => [row.row.line, row]));
    return index.text
      .split('\n')
      .map((line, position) => {
        const row = driftByLine.get(position + 1);
        return row === undefined ? line : PlanSync.#cellRewritten(line, row);
      })
      .join('\n');
  }

  static #subItemEditOf(
    outcome: PlanOutcome,
    { details, head, isMarked }: PlanSubItemStatement,
  ): PlanEdit {
    return {
      apply: (lines, item) => {
        if (isMarked(item)) {
          return lines;
        }
        return [
          ...lines.slice(0, item.endLine),
          `${' '.repeat(item.childIndent)}- ${PlanSync.#statementOf(head, details)}`,
          ...lines.slice(item.endLine),
        ];
      },
      item: outcome.item,
      judgedState: PlanVerdictKinds[outcome.verdict.verdict].judges,
    };
  }

  #landingNoteOf(pullRequests: readonly number[]): string {
    return `(${this.#options.date}: landed in ${PlanSync.#pullRequestsOf(pullRequests)})`;
  }

  #splitOf(outcome: PlanSplitOutcome): PlanEdit {
    const landed = collapsed(outcome.landed);
    const ticked = PlanSync.#noted(landed, {
      note: this.#landingNoteOf(outcome.landedPullRequests),
      sentenceCount: PlanItem.sentenceCountOf(landed),
    });
    return {
      apply: (lines, item) => {
        if (item.subItems.some(subItem => SplitSubItem.exec(subItem)?.at(1) === item.text)) {
          return lines;
        }
        const dropped = new Set([
          ...PlanSync.#indexesOf({ from: item.line, to: item.endLine }),
          ...item.nestedItems.flatMap(nested =>
            PartlyLandedSubItem.test(nested.text)
              ? PlanSync.#indexesOf({ from: nested.line - 1, to: nested.endLine })
              : [],
          ),
        ]);
        return lines.flatMap((line, index) => {
          if (index === item.line - 1) {
            const prefix = line.slice(0, line.indexOf(OpenCheckbox));
            return [
              `${prefix}${TickedCheckbox} ${ticked}`,
              `${prefix}${OpenCheckbox} ${collapsed(outcome.remaining)}`,
              `${' '.repeat(item.childIndent)}- Split ${this.#options.date} from: ${item.text}`,
            ];
          }
          return dropped.has(index) ? [] : [line];
        });
      },
      item: outcome.item,
      judgedState: PlanVerdictKinds[outcome.verdict.verdict].judges,
    };
  }

  #tickOf(outcome: PlanTickOutcome): PlanEdit {
    const note = this.#landingNoteOf(outcome.landedPullRequests);
    return {
      apply: (lines, item) => {
        const hasNote = item.landingNotes.includes(note);
        return lines.map((line, index) => {
          const ticked =
            index === item.line - 1 ? line.replace(OpenCheckbox, TickedCheckbox) : line;
          return index === item.endLine - 1 && !hasNote
            ? PlanSync.#noted(ticked, { note, sentenceCount: item.sentenceCount })
            : ticked;
        });
      },
      item: outcome.item,
      judgedState: PlanVerdictKinds[outcome.verdict.verdict].judges,
    };
  }

  public static of(options: PlanSyncOptions): PlanSync {
    return new PlanSync(options);
  }
}
