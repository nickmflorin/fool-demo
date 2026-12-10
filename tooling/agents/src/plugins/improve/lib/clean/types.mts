import type { CleanGroupRanks } from './constants.mts';
import type { LedgerFocusArea, ObservationEntry, UsableEntry } from '../ledger/types.mts';
import type { Severity } from '../schema/constants.mts';
import type { Candidate } from '../schema/types.mts';

/**
 * Defines the kinds of proposal `clean` can make.
 */
export type CleanGroup = keyof typeof CleanGroupRanks;

/**
 * Defines one step of a promote proposal, which moves a staged session candidate into the ledger.
 */
export type PromoteStep =
  | {
      readonly candidate: Candidate;
      readonly focus: string;
      readonly observation?: never;
      readonly op: 'add';
    }
  | {
      readonly candidate: Candidate;
      readonly focus?: never;
      readonly observation: UsableEntry<'observation'>;
      readonly op: 'log' | 'occur';
    };

export type CleanProposal = (
  | {
      readonly area: LedgerFocusArea;
      readonly entry?: never;
      readonly group: 'remove-focus';
      readonly needsArea?: never;
      readonly source?: never;
      readonly steps?: never;
    }
  | {
      readonly area?: never;
      readonly entry: ObservationEntry;
      readonly group: 'strand';
      readonly needsArea: true;
      readonly source: Record<string, unknown>;
      readonly steps?: never;
    }
  | {
      readonly area?: never;
      readonly entry: UsableEntry<'observation'>;
      readonly group: 'collapse' | 'reopen';
      readonly needsArea?: never;
      readonly source?: never;
      readonly steps?: never;
    }
  | {
      readonly area?: never;
      readonly entry: UsableEntry<'session'>;
      readonly group: 'delete-session';
      readonly needsArea?: never;
      readonly source?: never;
      readonly steps?: never;
    }
  | {
      readonly area?: never;
      readonly entry: UsableEntry<'session'>;
      readonly group: 'promote';
      readonly needsArea?: never;
      readonly source?: never;
      readonly steps: PromoteStep[];
    }
) & { readonly file: string; readonly summary: string };

/**
 * Defines a proposal `clean` offers, together with the id and the command that apply it.
 */
export type PlannedProposal = CleanProposal & { readonly command: string; readonly id: string };

/**
 * Defines the proposal that moves an observation out of a removed focus area into a named one.
 */
export type StrandProposal = Extract<PlannedProposal, { readonly group: 'strand' }>;

/**
 * Defines a problem `clean` reports for the developer to resolve, without proposing a fix.
 */
export interface CleanFlag {
  readonly code: string;
  readonly doctor?: string;
  readonly field: string;
  readonly file: string;
  readonly id: string;
  readonly message: string;
  readonly severity: Severity;
}

/**
 * Defines what `clean` found in a ledger: the flags it reports and the proposals it offers.
 */
export interface CleanPlan {
  readonly flags: CleanFlag[];
  readonly proposals: PlannedProposal[];
}
