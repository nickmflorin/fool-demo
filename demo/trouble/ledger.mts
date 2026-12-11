/**
 * One session's record of what the trouble injector planted and what the checks raised, kept in
 * the main checkout so every hook process of the session reads the same history.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { FindingTool, FixedBy, Stage } from './catalogue.mts';

import { troubleDirectoryOf, writeJsonAtomically } from './settings.mts';

/**
 * Where a planted defect stands: `withdrawn` where the agent's own edit removed it before any check
 * reported it, so the dashboard shows nothing for it.
 */
export type InjectionStatus = 'fixed' | 'planted' | 'raised' | 'withdrawn';

export interface LedgerInjection {
  readonly agentId: null | string;
  readonly at: string;
  readonly by: FixedBy;
  readonly defect: string;
  /**
   * The repository-relative path of the file.
   */
  readonly file: string;
  /**
   * The finding id the injection was raised under, once a check raised it.
   */
  readonly findingId: null | string;
  readonly fixedBy: FixedBy | null;
  readonly id: string;
  readonly line: number;
  readonly marker: string;
  readonly rule: string;
  readonly stage: Stage;
  readonly status: InjectionStatus;
  readonly tool: FindingTool;
  readonly toolUseId: null | string;
}

export interface LedgerFinding {
  readonly agentId: null | string;
  readonly file: string;
  readonly id: string;
  readonly injected: boolean;
  readonly stage: Stage;
  readonly tool: FindingTool;
}

export interface Ledger {
  /**
   * The tool calls the injector has already acted on, so no write is planted twice.
   */
  readonly fired: string[];
  readonly injections: LedgerInjection[];
  /**
   * The findings raised and not yet fixed.
   */
  readonly open: LedgerFinding[];
  readonly session: string;
  /**
   * The writes counted per agent (`lead` for the main session).
   */
  readonly writes: Record<string, number>;
}

const sessionsDirectoryOf = (mainCheckoutRoot: string): string =>
  join(troubleDirectoryOf(mainCheckoutRoot), 'sessions');

const ledgerPathOf = (mainCheckoutRoot: string, session: string): string =>
  join(sessionsDirectoryOf(mainCheckoutRoot), `${session.replaceAll(/[^\w-]/g, '_')}.json`);

export const emptyLedger = (session: string): Ledger => ({
  fired: [],
  injections: [],
  open: [],
  session,
  writes: {},
});

export const readLedger = (mainCheckoutRoot: string, session: string): Ledger => {
  try {
    const parsed = JSON.parse(
      readFileSync(ledgerPathOf(mainCheckoutRoot, session), 'utf8'),
    ) as Ledger;
    return { ...emptyLedger(session), ...parsed };
  } catch {
    return emptyLedger(session);
  }
};

export const writeLedger = (mainCheckoutRoot: string, ledger: Ledger): void => {
  writeJsonAtomically(ledgerPathOf(mainCheckoutRoot, ledger.session), ledger);
};

export const listLedgers = (mainCheckoutRoot: string): Ledger[] => {
  try {
    return readdirSync(sessionsDirectoryOf(mainCheckoutRoot))
      .filter(name => name.endsWith('.json'))
      .map(name => readLedger(mainCheckoutRoot, name.slice(0, -'.json'.length)));
  } catch {
    return [];
  }
};
