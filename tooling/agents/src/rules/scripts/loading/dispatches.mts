import { DateTime } from 'luxon';
import type { TranscriptDispatch } from '@tooling/monorepo/model';

import type { DispatchSpend } from './measure.mts';

import { spreadOf } from './spread.mts';

/**
 * Defines one dispatch a transcript holds and what it spent.
 */
export interface DispatchRow {
  readonly agent: string;
  readonly gateReadTokens: number;
  readonly isResumed: boolean;
  readonly session: string;
  readonly toolCalls: number;
  readonly usage: TranscriptDispatch['usage'];
  readonly wallSeconds: number;
}

interface DispatchGroup extends Pick<DispatchRow, 'agent' | 'isResumed'> {
  readonly rows: readonly DispatchRow[];
}

const TimestampZone = 'utc';

/**
 * Measures a dispatch's wall time in whole seconds, or zero where either end carries no timestamp.
 */
export const wallSecondsOf = (dispatch: TranscriptDispatch): number => {
  if (dispatch.startedAt === null || dispatch.endedAt === null) {
    return 0;
  }
  const started = DateTime.fromISO(dispatch.startedAt, { zone: TimestampZone });
  const ended = DateTime.fromISO(dispatch.endedAt, { zone: TimestampZone });
  return Math.round(ended.diff(started).as('seconds'));
};

/**
 * Totals the tokens a dispatch used, cache reads and cache writes included.
 */
export const totalTokensOf = ({
  cacheCreation,
  cacheRead,
  input,
  output,
}: DispatchRow['usage']): number => cacheCreation + cacheRead + input + output;

/**
 * Summarizes the spread of each agent's dispatch spend, with fresh and resumed dispatches kept
 * apart and the most dispatched agent first.
 *
 * @see {@link DispatchSpend} for why resumed dispatches are summarized apart.
 */
export const spendOf = (dispatches: readonly DispatchRow[]): DispatchSpend[] => {
  const groups = dispatches.reduce((grouped, row) => {
    const key = `${row.agent}\t${String(row.isResumed)}`;
    grouped.set(key, {
      agent: row.agent,
      isResumed: row.isResumed,
      rows: [...(grouped.get(key)?.rows ?? []), row],
    });
    return grouped;
  }, new Map<string, DispatchGroup>());
  return [...groups.values()]
    .map(({ agent, isResumed, rows }) => ({
      agent,
      dispatches: rows.length,
      gateReadTokens: spreadOf(rows.map(row => row.gateReadTokens)),
      isResumed,
      tokens: spreadOf(rows.map(row => totalTokensOf(row.usage))),
      toolCalls: spreadOf(rows.map(row => row.toolCalls)),
      wallSeconds: spreadOf(rows.map(row => row.wallSeconds)),
    }))
    .toSorted((left, right) => right.dispatches - left.dispatches);
};
