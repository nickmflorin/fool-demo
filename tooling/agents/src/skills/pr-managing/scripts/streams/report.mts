import type { TextColumn } from '@tooling/lib/text-columns';
import { textTableLinesOf } from '@tooling/lib/text-columns';
import { shortShaOf, StreamSessionsReport } from '@tooling/monorepo/model';

import type { StreamReport, StreamReportPullRequest } from './types.mts';

const Absent = '-';

const Columns: readonly TextColumn<StreamReportPullRequest>[] = [
  { cellOf: row => String(row.number), title: 'PR' },
  { cellOf: row => row.role, title: 'Role' },
  { cellOf: row => row.branch, title: 'Branch' },
  { cellOf: row => row.author, title: 'Author' },
  { cellOf: row => (row.draft ? 'draft' : 'ready'), title: 'State' },
  { cellOf: row => (row.behind === null ? '?' : String(row.behind)), title: 'Behind' },
  { cellOf: row => shortShaOf(row.headSha), title: 'Head' },
  { cellOf: row => row.owner ?? Absent, title: 'Owner' },
  { cellOf: row => row.worktree ?? Absent, title: 'Worktree' },
];

const renderStream = ({ base, bottom, outcome, pullRequests }: StreamReport): string =>
  [
    `Stream from #${String(bottom)} onto ${base}: ${StreamSessionsReport.outcomeTextOf(outcome)}`,
    ...textTableLinesOf(pullRequests, Columns),
  ].join('\n');

/**
 * Renders the streams as text, one table beneath a heading line for each stream that states the
 * stream's outcome, where each row names its pull request's role in the operation and its owner.
 */
export const renderStreamsTable = (streams: readonly StreamReport[]): string =>
  streams.map(renderStream).join('\n\n');

/**
 * Renders the streams as the JSON the command prints under `--json`, where each pull request
 * carries its role in the operation and its owner, and each stream its outcome.
 */
export const renderStreamsJson = (streams: readonly StreamReport[]): string =>
  JSON.stringify(streams, null, 2);
