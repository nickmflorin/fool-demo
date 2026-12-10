import type { TextColumn } from '@tooling/lib/text-columns';
import { textTableLinesOf } from '@tooling/lib/text-columns';

import type { StreamSessionsReportRow } from './types.mts';

import { Lazy } from '../../base/index.mts';
import { StreamOutcomeKind } from '../../claude/index.mts';

import { PullRequestStreamState, StreamSessionsAbsentCell } from './constants.mts';

const ownerTextOf = (ownerName: null | string): string =>
  ownerName === null ? 'no owner' : `owner ${ownerName}`;

const Columns: readonly TextColumn<StreamSessionsReportRow>[] = [
  { cellOf: row => String(row.number), title: 'PR' },
  { cellOf: row => row.branch, title: 'Branch' },
  { cellOf: row => (row.behind === null ? '?' : String(row.behind)), title: 'Behind' },
  {
    cellOf: row => (row.bottom === null ? StreamSessionsAbsentCell : String(row.bottom)),
    title: 'Bottom',
  },
  { cellOf: row => StreamSessionsReport.outcomeTextOf(row.outcome), title: 'Outcome' },
  { cellOf: row => row.worktree ?? StreamSessionsAbsentCell, title: 'Worktree' },
];

/**
 * Renders the rows of a survey of pull request streams as a table or as JSON.
 */
export class StreamSessionsReport {
  public readonly rows: readonly StreamSessionsReportRow[];
  readonly #json = new Lazy((): string => JSON.stringify(this.rows, null, 2));
  readonly #table = new Lazy((): string => textTableLinesOf(this.rows, Columns).join('\n'));

  private constructor(rows: readonly StreamSessionsReportRow[]) {
    this.rows = rows;
  }

  public get json(): string {
    return this.#json.value;
  }

  public get table(): string {
    return this.#table.value;
  }

  public static of(rows: readonly StreamSessionsReportRow[]): StreamSessionsReport {
    return new StreamSessionsReport(rows);
  }

  public static outcomeTextOf(outcome: StreamSessionsReportRow['outcome']): string {
    switch (outcome.kind) {
      case PullRequestStreamState.Current:
        return `skipped as current; ${StreamSessionsReport.outcomeTextOf(outcome.claim)}`;
      case StreamOutcomeKind.Beside:
        return (
          `${ownerTextOf(outcome.ownerName)}; ` +
          `worked beside by ${outcome.sessionNames.join(', ')}`
        );
      case StreamOutcomeKind.None:
        return `${ownerTextOf(outcome.ownerName)}; no session writing`;
    }
  }
}
