import type { Plan } from '../document/index.mts';
import type { PlanFacts, PlanNextWork, PlanRelations } from '../facts/index.mts';
import type { PlanAnalysisVerdict, PlanReportRun } from '../run/index.mts';

/**
 * Defines what a {@link PlanReport} reports on.
 */
export interface PlanReportOptions {
  readonly analysis?: null | PlanAnalysisVerdict;
  readonly facts: PlanFacts;
  readonly isFullDepth: boolean;
  readonly plan: Plan;
  readonly relations: PlanRelations;
  readonly run?: PlanReportRun;
}

/**
 * Defines what a {@link PlanReportAnalysis} renders an analysis verdict against.
 */
export interface PlanReportAnalysisOptions {
  readonly facts: PlanFacts;
  readonly plan: Plan;
  readonly relations: PlanRelations;
  readonly verdict: PlanAnalysisVerdict;
}

/**
 * Defines a page with open work in the order the report lists it, with the analyst's reason where
 * the analyst ranked the page.
 */
export interface PlanRankedNextWork {
  readonly reason: null | string;
  readonly work: PlanNextWork;
}

/**
 * Defines the report sections an analysis verdict decides, which the report renders from the
 * script's own findings where no analysis ran.
 */
export interface PlanReportAnalysisSections {
  readonly issues: readonly string[];
  readonly nextWork: readonly string[];
  readonly parts: readonly string[];
  readonly related: readonly string[];
}
