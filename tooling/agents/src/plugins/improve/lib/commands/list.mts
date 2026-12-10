import type { TextColumn } from '@tooling/lib/text-columns';
import { textTableLinesOf } from '@tooling/lib/text-columns';

import type { HelpRow, ObservationSummary } from '../cli/types.mts';
import type { Status, UsableEntry } from '../ledger/types.mts';

import {
  byUpdatedDescending,
  defineCommand,
  noExtraPositionals,
  open,
  refuse,
  stringOption,
  summarizeObservation,
  usableArea,
  withSkipped,
} from '../cli/command.mts';
import { isOneOf } from '../guards.mts';
import { Statuses } from '../ledger/constants.mts';
import { discardsSightings, usableObservations } from '../ledger/ledger.mts';

export const booleans = ['brief'];

export const help: HelpRow[] = [
  {
    prints:
      'Default status filter shows `open` and `logged`. `--brief`: one line per observation, ' +
      '`<id>  <title>  [<status>]`, sorted by `updated` descending. Without `--brief`: a table ' +
      'with focus, id, title, status, count of sightings, last seen, tracking refs. A suppressed ' +
      'observation whose suppress discards sightings shows its status as `suppressed, not ' +
      'recording`; `--status suppressed` matches both',
    section: 'Observations',
    usage:
      'list [--focus <id>] [--status ' +
      'open|handled|logged|resolved|suppressed|researching|findings|all] [--brief]',
    writes: 'Nothing',
  },
];

type ListedRow = {
  readonly label: string;
  readonly summary: ObservationSummary;
};

const Columns: readonly TextColumn<ListedRow>[] = [
  { cellOf: row => row.summary.focus, title: 'focus' },
  { cellOf: row => row.summary.id, title: 'id' },
  { cellOf: row => row.summary.title, title: 'title' },
  { cellOf: row => row.label, title: 'status' },
  { cellOf: row => String(row.summary.sightings), title: 'sightings' },
  { cellOf: row => row.summary.lastSeen ?? '', title: 'last seen' },
  { cellOf: row => row.summary.tracking.join(', '), title: 'tracking' },
];

const listedRow = (entry: UsableEntry<'observation'>, now: Date): ListedRow => {
  const summary = summarizeObservation(entry, now);
  return {
    label:
      summary.status === 'suppressed' && discardsSightings(entry.document, now)
        ? 'suppressed, not recording'
        : summary.status,
    summary,
  };
};

const briefRow = (row: ListedRow): string =>
  `${row.summary.id}  ${row.summary.title}  [${row.label}]`;

const DefaultStatuses = new Set<Status>(['logged', 'open']);

interface RenderRowsOptions {
  readonly brief: boolean;
  readonly status: 'all' | Status | undefined;
}

const emptyMessage = (status: RenderRowsOptions['status']): string => {
  if (status === undefined) {
    return 'no open or logged observations';
  }
  return `no ${status === 'all' ? '' : `${status} `}observations`;
};

const renderRows = (rows: readonly ListedRow[], options: RenderRowsOptions): string => {
  if (rows.length === 0) {
    return emptyMessage(options.status);
  }
  return options.brief ? rows.map(briefRow).join('\n') : textTableLinesOf(rows, Columns).join('\n');
};

export const run = defineCommand({
  options: ['focus', 'status', 'brief'],
  run: (args, io) => {
    noExtraPositionals(args, 0);
    const { ledger } = open(io);
    const status = stringOption(args, 'status');
    if (status !== undefined && status !== 'all' && !isOneOf(Statuses, status)) {
      refuse(`--status must be one of ${[...Statuses, 'all'].join(', ')}`);
    }
    const focus = stringOption(args, 'focus');
    if (focus !== undefined) {
      usableArea(ledger, focus);
    }
    const now = io.now();
    const rows = usableObservations(ledger)
      .flatMap(entry =>
        focus === undefined || entry.context.dir === focus ? [listedRow(entry, now)] : [],
      )
      .filter(row =>
        status === undefined
          ? DefaultStatuses.has(row.summary.status)
          : status === 'all' || row.summary.status === status,
      )
      .sort((left, right) => byUpdatedDescending(left.summary, right.summary));
    return withSkipped(ledger, renderRows(rows, { brief: args.has('brief'), status }), {
      observations: rows.map(row => row.summary),
    });
  },
});
