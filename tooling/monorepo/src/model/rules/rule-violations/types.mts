import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { RuleDiffModelCaller } from '../rule-diff/index.mts';
import type { GateTable } from '../selection/gates/index.mts';

/**
 * Defines the reasons a recorded write cannot be counted against a rule.
 */
export const RuleViolationCountFailure = Object.freeze({
  Oversized: 'oversized',
  Unavailable: 'unavailable',
  Unmeasurable: 'unmeasurable',
  Unsampled: 'unsampled',
} as const);

export type RuleViolationCountFailure =
  (typeof RuleViolationCountFailure)[keyof typeof RuleViolationCountFailure];

/**
 * Defines the write and the rule a count error reports on, with the reason the count failed.
 */
export interface RuleViolationCountErrorConfig extends ToolingErrorConfig {
  readonly code: RuleViolationCountFailure;
  readonly path: string;
  readonly reason: string;
  readonly stem: string;
}

/**
 * An extension of {@link ToolingError} that reports why one recorded write could not be counted
 * against one rule.
 */
export class RuleViolationCountError extends ToolingError<RuleViolationCountErrorConfig> {
  public get code(): RuleViolationCountFailure {
    return this.config.code;
  }

  public get path(): string {
    return this.config.path;
  }

  public get reason(): string {
    return this.config.reason;
  }

  public get stem(): string {
    return this.config.stem;
  }

  protected describe(): string {
    return `${this.config.stem} could not be judged on ${this.config.path}: ${this.config.reason}`;
  }
}

/**
 * Defines the outcome of counting a rule's violations in one write: that the rule does not bind the
 * write, or the number of violations the judge found.
 */
export type RuleViolationCount =
  | { readonly applies: false; readonly violations?: never }
  | { readonly applies: true; readonly violations: number };

/**
 * Defines what a {@link RuleViolationCounter} is built over.
 */
export interface RuleViolationCounterOptions {
  readonly gates: GateTable;
  readonly judge: RuleDiffModelCaller;
}
