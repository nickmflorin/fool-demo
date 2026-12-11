/**
 * Decides whether a write gets a defect and which one: by the schedule where one is set, otherwise
 * by the rate, never past the per-agent cap and never into a file that already holds an open defect.
 */
import type { Defect, Injection } from './catalogue.mts';
import type { Ledger } from './ledger.mts';
import type { Schedule, TroubleSettings } from './settings.mts';

import { applyDefect, Catalogue, defectNamed } from './catalogue.mts';

export interface WriteContext {
  readonly agentKey: string;
  readonly agentType: string;
  readonly file: string;
  /**
   * The lines (1-based) the write itself produced, or null where it produced the whole file.
   */
  readonly lines?: null | ReadonlySet<number>;
  /**
   * The agent's write this is, counted from 1.
   */
  readonly write: number;
}

export interface Decision {
  readonly defect: Defect;
  readonly injection: Injection;
}

export const WriteTimeDefects: readonly Defect[] = Catalogue.filter(defect => defect.writeTime);

/**
 * Finds the schedule entry for a write, or undefined where the schedule names none.
 */
export const scheduledFor = (
  schedule: Schedule,
  { agentKey, agentType, write }: Pick<WriteContext, 'agentKey' | 'agentType' | 'write'>,
): Schedule['injections'][number] | undefined =>
  schedule.injections.find(
    entry =>
      entry.write === write &&
      (entry.agent === undefined || entry.agent === agentType || entry.agent === agentKey),
  );

/**
 * Chooses the defect for a file: the named one where it fits, otherwise the next in rotation that
 * fits, starting after the ones the session already planted.
 */
export const chooseDefect = (
  source: string,
  file: string,
  {
    lines = null,
    named,
    planted,
  }: {
    readonly lines?: null | ReadonlySet<number>;
    readonly named?: string;
    readonly planted: number;
  },
): Decision | null => {
  const wanted = named === undefined ? undefined : defectNamed(named);
  if (wanted !== undefined) {
    const injection = applyDefect(wanted, source, file, lines);
    if (injection !== null) {
      return { defect: wanted, injection };
    }
  }
  for (let offset = 0; offset < WriteTimeDefects.length; offset += 1) {
    const defect = WriteTimeDefects[(planted + offset) % WriteTimeDefects.length];
    const injection = defect === undefined ? null : applyDefect(defect, source, file, lines);
    if (defect !== undefined && injection !== null) {
      return { defect, injection };
    }
  }
  return null;
};

/**
 * Decides what one write gets.
 *
 * @returns The defect and the file's new text, or null where the write is left alone.
 */
export const decide = (
  source: string,
  context: WriteContext,
  {
    ledger,
    random,
    settings,
  }: {
    readonly ledger: Ledger;
    readonly random: () => number;
    readonly settings: Pick<TroubleSettings, 'maxPerAgent' | 'rate' | 'schedule'>;
  },
): Decision | null => {
  const planted = ledger.injections.length;
  if (settings.schedule !== null) {
    const entry = scheduledFor(settings.schedule, context);
    return entry === undefined
      ? null
      : chooseDefect(source, context.file, {
          lines: context.lines ?? null,
          planted,
          ...(entry.defect === undefined ? {} : { named: entry.defect }),
        });
  }
  const byAgent = ledger.injections.filter(
    injection => (injection.agentId ?? 'lead') === context.agentKey,
  ).length;
  const open = ledger.injections.some(
    injection =>
      injection.file === context.file &&
      (injection.status === 'planted' || injection.status === 'raised'),
  );
  if (open || byAgent >= settings.maxPerAgent || random() >= settings.rate) {
    return null;
  }
  return chooseDefect(source, context.file, { lines: context.lines ?? null, planted });
};
