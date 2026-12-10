import type { LoadingContext, StartRoot } from './measure.mts';
import type { WriteGateDenialKind } from '../../hooks/write-scope-reminder/denial-reader.mts';

/**
 * Defines the running count of transcripts for one start root and context, by the checkout their
 * attached rules came from.
 */
export interface RootTally {
  both: number;
  readonly context: LoadingContext;
  mainRoot: number;
  otherRoot: number;
  readonly startRoot: StartRoot;
  transcripts: number;
}

interface HoldTally {
  contexts: number;
  readAfter: number;
}

/**
 * Defines the running count of transcripts and calls for one act in one context.
 */
export interface ActTally {
  calls: number;
  readonly context: LoadingContext;
  readonly family: string;
  readonly name: string;
  transcripts: number;
}

/**
 * Defines the running count of the denials of one kind that listed one rule.
 */
export interface DenialRuleTally {
  count: number;
  readonly kind: WriteGateDenialKind;
  readonly stem: string;
}

/**
 * Defines one agent context's row of the per-session loading report.
 */
export interface LoadingAgentRow {
  /**
   * The count of advisory notices on the context's calls that no write-holding denial answered.
   */
  readonly advisories: number;
  readonly agent: string;
  readonly calls: number;
  readonly denials: number;
  readonly ruleReadTokens: number;
  readonly session: string;
  readonly startedAt: null | string;
  readonly startingContextTokens: null | number;
}

/**
 * Defines each rule's hold tally for each kind of context, keyed by the rule's stem.
 */
export type HoldTallies = Map<string, Record<LoadingContext, HoldTally>>;

/**
 * Defines the names of the gate-cost counts, in the order of the gate-cost table's columns.
 */
export const GateCostCountNames = [
  'denials',
  'denialTurns',
  'laterDenialTurns',
  'singleRuleDenials',
  'singleRuleTurns',
  'cards',
  'cardTokens',
  'aheadCards',
  'aheadCardTokens',
  'siblingCards',
  'siblingCardTokens',
  'repeatedCards',
  'referencedCards',
  'cutDenials',
  'overBudgetDenials',
  'preloadedRepeatCards',
  'preloadedRepeatCardTokens',
] as const;

export type GateCostCountName = (typeof GateCostCountNames)[number];

/**
 * Defines one kind of context's gate-cost counts, keyed by count name.
 */
export type GateCostCounts = Record<GateCostCountName, number>;
