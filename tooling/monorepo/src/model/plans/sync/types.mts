import type { PlanEditFindingKind, PlanItemState } from '../../../config/plans.mts';
import type { Plan, PlanItem } from '../document/index.mts';
import type { PlanDate } from '../facts/index.mts';
import type { PlanOutcomes } from '../run/index.mts';

/**
 * Defines the outcomes a {@link PlanSync} applies, the plan it applies them to and the date its
 * notes carry.
 */
export interface PlanSyncOptions {
  readonly date: PlanDate;
  readonly outcomes: PlanOutcomes;
  readonly plan: Plan;
}

/**
 * Defines one edit a sync makes to an item, with the item state the edit's verdict judged.
 */
export interface PlanEdit {
  readonly apply: (lines: readonly string[], item: PlanItem) => readonly string[];
  readonly item: PlanItem;
  readonly judgedState: PlanItemState;
}

/**
 * Defines the head and the details a sync writes as one dated sub-item.
 */
export interface PlanSubItemStatement {
  readonly details: readonly (string | undefined)[];
  readonly head: string;
  /**
   * The check that an item already carries a sub-item of this kind, whatever its date and wording,
   * which leaves the item as it is.
   */
  readonly isMarked: (item: PlanItem) => boolean;
}

/**
 * Defines a span of line indexes, its end left out, that a sync drops from a page.
 */
export interface PlanIndexSpan {
  readonly from: number;
  readonly to: number;
}

/**
 * Defines the landing note a sync appends to an item it ticks.
 */
export interface PlanLandingNote {
  readonly note: string;
  readonly sentenceCount: number;
}

/**
 * Defines the plan before and after the edit a {@link PlanEditAudit} audits.
 */
export interface PlanEditAuditOptions {
  readonly after: Plan;
  readonly before: Plan;
}

/**
 * Defines an item before an edit, with the item keeping its id after the edit where one does.
 */
export interface PlanItemRevision {
  readonly after: null | PlanItem;
  readonly before: PlanItem;
}

/**
 * Defines the place on a page at which an edit audit matches a split's ticked half to its
 * remaining half.
 */
export interface PlanItemPlace {
  readonly indent: number;
  readonly line: number;
}

/**
 * Defines an item with the defect an edit audit found on it.
 */
export interface PlanEditFindingOptions {
  readonly item: PlanItem;
  readonly kind: PlanEditFindingKind;
}
