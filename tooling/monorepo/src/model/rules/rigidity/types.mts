import type { RecordedWrite } from '../recorded-write.mts';
import type { RuleViolationCounter, RuleViolationCountFailure } from '../rule-violations/index.mts';
import type { ILibraryRule } from '../types.mts';

import { AgentModels } from '../../../config/agents.mts';

/**
 * Defines the tier a write falls under when its recording names no model.
 */
export const UnknownModelTier = 'unknown';

/**
 * Defines every tier a screen row can carry: each agent model and the unknown tier.
 */
export const RigidityTiers = [...AgentModels, UnknownModelTier] as const;

/**
 * Defines the model tier a screen row groups its writes under.
 */
export type RigidityTier = (typeof RigidityTiers)[number];

/**
 * Defines how many writes a cell could not count, by the reason each could not be counted.
 */
export type RigidityUncounted = Readonly<Record<RuleViolationCountFailure, number>>;

/**
 * Defines the tally of one group of sampled writes for one rule.
 */
export interface RigidityScreenCell {
  readonly counted: number;
  /**
   * The violations found per counted write, or null where nothing was counted.
   */
  readonly rate: null | number;
  readonly uncounted: RigidityUncounted;
  readonly violations: number;
}

/**
 * Defines the screen's finding for one rule and one model tier.
 */
export interface RigidityScreenRow {
  readonly stem: string;
  readonly tier: RigidityTier;
  /**
   * The tally of the writes held on the rule whose context neither read nor was carded it.
   */
  readonly withoutRule: RigidityScreenCell;
  /**
   * The tally of the writes held on the rule whose context read it or was carded it.
   */
  readonly withRule: RigidityScreenCell;
}

/**
 * Defines what one screen run found: a row per rule and model tier, and the writes it could not
 * judge.
 */
export interface RigidityScreenReport {
  /**
   * The number of edits, retried writes aside, that no row holds because the transcript recorded no
   * original file for them.
   */
  readonly notJudged: number;
  readonly rows: readonly RigidityScreenRow[];
}

/**
 * Defines what one screen run covers: the rules, the writes and how many writes to sample.
 */
export interface RigidityScreenInput {
  /**
   * The most writes judged at once.
   *
   * @default RuleDiffMaxParallelJudgments
   */
  readonly concurrency?: number;
  readonly rules: readonly ILibraryRule[];
  /**
   * The most writes judged in each cell (one rule, one tier, with or without the rule), taken
   * evenly spaced, in arrival order, across the writes that are neither retried nor edits with no
   * recorded original.
   */
  readonly sampleSize: number;
  /**
   * The recorded writes, of which a retried write and an edit with no recorded original are never
   * sampled.
   */
  readonly writes: readonly RecordedWrite[];
}

/**
 * Defines what a {@link RigidityScreen} is built over.
 */
export interface RigidityScreenOptions {
  readonly counter: RuleViolationCounter;
}
