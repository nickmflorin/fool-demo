import type { PlanRunStep, PlanTickedScope } from '@tooling/monorepo/config/plans';
import type {
  IPlanGit,
  IPlanGitHub,
  Plan,
  PlanAnalysis,
  PlanAnalysisError,
  PlanAnalysisVerdict,
  PlanAttribution,
  PlanBatch,
  PlanDate,
  PlanFileGaps,
  PlanReportRun,
  PlanRun,
  PlanRunAnalysingStep,
  PlanRunFileReader,
  PlanRunSettings,
} from '@tooling/monorepo/model';

import type { SyncingPlansMode, SyncingPlansRunMode } from './constants.mts';

/**
 * Defines the arguments every mode of the docs-syncing-plan command takes.
 */
export interface SyncingPlansSharedArguments {
  readonly base: string | undefined;
  readonly isFullDepth: boolean;
  /**
   * The phase numbers and pages the plan is narrowed to, unset where the command line names none.
   */
  readonly pageFilters: readonly string[] | undefined;
  readonly plan: string;
  readonly tickedScope: PlanTickedScope | undefined;
}

/**
 * Defines the parsed command line of docs-syncing-plan, where only a run mode carries a run
 * directory.
 */
export type SyncingPlansArguments = SyncingPlansSharedArguments &
  (
    | {
        readonly mode: Exclude<SyncingPlansMode, SyncingPlansRunMode>;
        readonly runDirectory?: never;
      }
    | { readonly mode: SyncingPlansRunMode; readonly runDirectory: string }
  );

/**
 * Defines the parsed command line of a mode that works inside a run directory.
 */
export type SyncingPlansRunArguments = Extract<
  SyncingPlansArguments,
  { readonly runDirectory: string }
>;

/**
 * Defines the process inputs the command resolves once and every mode runs with.
 */
export interface SyncingPlansEnvironment {
  readonly date: PlanDate;
  readonly git: IPlanGit;
  readonly github: IPlanGitHub;
  readonly root: string;
}

/**
 * Defines a run a mode works on, with the plan it judges and what the mode needs to evaluate its
 * verdicts.
 */
export interface SyncingPlansOpenedRun {
  readonly attribution: PlanAttribution;
  readonly plan: Plan;
  readonly readFile: PlanRunFileReader;
  readonly run: PlanRun;
}

/**
 * Defines the part of a batch that writing its brief into a run directory needs.
 */
export type SyncingPlansBrief = Pick<PlanBatch, 'briefFile' | 'briefIn'>;

/**
 * Defines a brief composed into its text, with the name of the file it is written to.
 */
export interface SyncingPlansComposedBrief {
  readonly briefFile: string;
  readonly text: string;
}

/**
 * Defines the options for reusing the run a `--run` directory already records.
 */
export interface SyncingPlansReuseRunOptions {
  readonly args: SyncingPlansRunArguments;
  readonly environment: SyncingPlansEnvironment;
}

/**
 * Defines the name of a setting a run records, which a later command line cannot change.
 */
export type SyncingPlansRunSetting = keyof PlanRunSettings;

/**
 * Defines the options for reporting the batches of a step that still await a verdict.
 */
export interface SyncingPlansAwaitVerdictsOptions {
  readonly gaps: PlanFileGaps;
  readonly runDirectory: string;
  readonly step: PlanRunStep;
}

/**
 * Defines the options for the report step that the state of the run's analysis decides.
 */
export interface SyncingPlansAnalysedReportOptions extends PlanRunAnalysingStep {
  readonly runDirectory: string;
}

/**
 * Defines the options for writing a run's report into its directory.
 */
export interface SyncingPlansWrittenReportOptions {
  readonly analysis: null | PlanAnalysisVerdict;
  readonly evaluated?: PlanReportRun;
  readonly runDirectory: string;
}

/**
 * Defines the options for reporting an analysis that the issues or pull requests read from GitHub
 * have since outdated.
 */
export interface SyncingPlansStaleAnalysisOptions {
  readonly analysis: PlanAnalysis;
  readonly runDirectory: string;
}

/**
 * Defines the options for reporting an analysis whose verdict file was refused.
 */
export interface SyncingPlansRefusedAnalysisOptions extends SyncingPlansStaleAnalysisOptions {
  readonly error: PlanAnalysisError;
}
