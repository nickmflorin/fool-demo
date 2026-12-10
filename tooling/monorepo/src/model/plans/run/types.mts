import type { PlanAnalysisStateKind, PlanRunReportStepKind } from './constants.mts';
import type { PlanAnalysisError } from './errors.mts';
import type { PlanAnalysis } from './plan-analysis.mts';
import type { PlanBatch } from './plan-batch.mts';
import type { PlanBatches } from './plan-batches.mts';
import type { PlanRun } from './plan-run.mts';
import type { PlanVerdicts } from './plan-verdicts.mts';
import type {
  PlanAnalysisCoverageSchema,
  PlanAnalysisFileSchema,
  PlanAnalysisFlaggedSchema,
  PlanAnalysisNextSchema,
  PlanAnalysisReferenceSchema,
  PlanAnalysisRelatedSchema,
  PlanAnalysisReorganizationSchema,
  PlanAnalysisSplitSchema,
  PlanReviewSchema,
  PlanRunBatchSchema,
  PlanRunRefuteBatchSchema,
  PlanRunSchema,
  PlanVerdictSchema,
} from './schemas.mts';
import type { PlanPartialHold, PlanRunStep, PlanTickedScope } from '../../../config/plans.mts';
import type { Plan, PlanItem, PlanStatement } from '../document/index.mts';
import type { PlanAttribution, PlanFacts, PlanGatheredIssue } from '../facts/index.mts';
import type { z } from 'zod';

/**
 * Defines a Today statement with the verdict it was given.
 */
export interface PlanStatementOutcome {
  readonly statement: PlanStatement;
  readonly verdict: PlanVerdict;
}

/**
 * Defines an entry of a batch, which is either a plan item or a page's Today statement.
 */
export type PlanJudgeEntry =
  | { readonly item: PlanItem; readonly statement?: never }
  | { readonly item?: never; readonly statement: PlanStatement };

/**
 * Defines the plan {@link PlanBatches} divides into batches, which of its ticked items are judged
 * again, and what the briefs draw on.
 */
export interface PlanBatchesOptions {
  readonly attribution: PlanAttribution;
  readonly facts: PlanFacts;
  readonly plan: Plan;
  readonly tickedScope: PlanTickedScope;
}

/**
 * Defines one batch's entries, step and index, with the facts, attribution and proposed verdicts
 * its brief draws on.
 */
export interface PlanBatchOptions {
  readonly attribution: PlanAttribution;
  readonly entries: readonly PlanJudgeEntry[];
  readonly facts: PlanFacts;
  readonly index: number;
  readonly proposals: ReadonlyMap<string, PlanVerdict>;
  readonly step: PlanRunStep;
}

/**
 * Defines an agent's output file that was refused, with the reason it was refused.
 */
export interface PlanRefusedFile {
  readonly detail: string;
  readonly file: string;
}

/**
 * Defines the agents' output files that a read found missing or refused.
 */
export interface PlanFileGaps {
  readonly missingFiles: readonly string[];
  readonly refusedFiles: readonly PlanRefusedFile[];
}

/**
 * Defines the evaluated result of a run that a report shows.
 */
export interface PlanReportRun extends PlanFileGaps {
  readonly batches: PlanBatches;
  readonly outcomes: PlanOutcomes;
  readonly verdicts: PlanVerdicts;
}

/**
 * Defines an agent's output file as a run reads it.
 */
export interface PlanRunFile {
  readonly file: string;
  readonly text: null | string;
}

/**
 * Defines a reader of a run's file by name, which gives `null` for a file that does not exist.
 */
export type PlanRunFileReader = (file: string) => null | string;

/**
 * Defines the judging output files {@link PlanVerdicts.read} reads and the plan it resolves their
 * verdicts against.
 */
export interface PlanVerdictFilesOptions {
  readonly files: readonly PlanRunFile[];
  readonly plan: Plan;
}

/**
 * Defines the parsed output files a read accepted, beside the files it found missing or refused.
 */
export interface PlanFilesRead<T> extends PlanFileGaps {
  readonly accepted: readonly T[];
}

/**
 * Defines the verdicts read from judging output files, beside the files missing or refused.
 */
export interface PlanVerdictsRead extends PlanFileGaps {
  readonly verdicts: PlanVerdicts;
}

/**
 * Defines the reviews read from refuting output files, beside the files missing or refused.
 */
export interface PlanReviewsRead extends PlanFileGaps {
  readonly reviews: readonly PlanReview[];
}

export type PlanRunData = z.infer<typeof PlanRunSchema>;

export type PlanRunBatch = z.infer<typeof PlanRunBatchSchema>;

export type PlanRunRefuteBatch = z.infer<typeof PlanRunRefuteBatchSchema>;

/**
 * Defines the refuting batches a run is compared with or records, with the judged verdicts their
 * proposals come from.
 */
export interface PlanRunRefuteOptions {
  readonly batches: readonly PlanBatch[];
  readonly verdicts: PlanVerdicts;
}

/**
 * Defines the settings of a run that a command line may give, each unset where it leaves one out.
 */
export interface PlanRunSettings {
  readonly base?: string;
  readonly pageFilters?: readonly string[];
  readonly tickedScope?: PlanTickedScope;
}

/**
 * Defines what the checks of a run's settings read.
 */
export interface PlanRunSettingsContext {
  readonly given: PlanRunSettings;
  readonly recorded: PlanRunData;
}

/**
 * Defines what {@link PlanRun.start} starts a run from.
 */
export interface PlanRunStartOptions {
  readonly batches: readonly PlanBatch[];
  readonly facts: PlanFacts;
  readonly isFullDepth: boolean;
  readonly pageFilters: readonly string[];
  readonly planPath: string;
  readonly tickedScope: PlanTickedScope;
}

/**
 * Defines the plan and the attribution a run's batches are rebuilt over.
 */
export interface PlanRunBatchesOptions {
  readonly attribution: PlanAttribution;
  readonly plan: Plan;
}

/**
 * Defines the plan and the file reader a run's judging verdicts are read through.
 */
export interface PlanRunVerdictsOptions {
  readonly plan: Plan;
  readonly readFile: PlanRunFileReader;
}

/**
 * Defines what {@link PlanRun.evaluate} rebuilds a run's batches over and reads its output files
 * through.
 */
export interface PlanRunEvaluateOptions extends PlanRunBatchesOptions {
  readonly readFile: PlanRunFileReader;
}

/**
 * Defines the plan {@link PlanRun.judgeBatchesOf} divides into judging batches, with the run's
 * depth, since a quick run trusts the checkboxes and judges nothing.
 */
export interface PlanRunJudgeOptions extends PlanBatchesOptions {
  readonly isFullDepth: boolean;
}

/**
 * Defines what a run's analysing step is built from, with the run's evaluated outcomes where a
 * full run judged and refuted its items.
 */
export interface PlanRunAnalysisOptions extends PlanRunEvaluateOptions {
  readonly evaluated?: PlanReportRun;
}

/**
 * Defines the state a run's analysis verdict file is in, as a report step reads it.
 */
export type PlanAnalysisState =
  | {
      readonly error: PlanAnalysisError;
      readonly kind: typeof PlanAnalysisStateKind.Invalid;
      readonly verdict?: never;
    }
  | {
      readonly error?: never;
      readonly kind: typeof PlanAnalysisStateKind.Missing;
      readonly verdict?: never;
    }
  | {
      readonly error?: never;
      readonly kind: typeof PlanAnalysisStateKind.Stale;
      readonly verdict?: never;
    }
  | {
      readonly error?: never;
      readonly kind: typeof PlanAnalysisStateKind.Valid;
      readonly verdict: PlanAnalysisVerdict;
    };

/**
 * Defines a report step that waits on the output files a step of the run is missing or had
 * refused.
 */
export interface PlanRunAwaitingStep {
  readonly analysis?: never;
  readonly batches?: never;
  readonly evaluated?: never;
  readonly gaps: PlanFileGaps;
  readonly kind: typeof PlanRunReportStepKind.Awaiting;
  readonly run?: never;
  readonly state?: never;
  readonly step: PlanRunStep;
}

/**
 * Defines a report step that hands refuting batches to agents, with the run that records them.
 */
export interface PlanRunRefutingStep {
  readonly analysis?: never;
  readonly batches: readonly PlanBatch[];
  readonly evaluated?: never;
  readonly gaps?: never;
  readonly kind: typeof PlanRunReportStepKind.Refuting;
  readonly run: PlanRun;
  readonly state?: never;
  readonly step?: never;
}

/**
 * Defines a report step that hands the plan to the analyst, with the state of its verdict file and
 * the run's evaluated outcomes where a full run has them.
 */
export interface PlanRunAnalysingStep {
  readonly analysis: PlanAnalysis;
  readonly batches?: never;
  readonly evaluated?: PlanReportRun;
  readonly gaps?: never;
  readonly kind: typeof PlanRunReportStepKind.Analysing;
  readonly run: PlanRun;
  readonly state: PlanAnalysisState;
  readonly step?: never;
}

/**
 * Defines the step a report of a run is at, which {@link PlanRun.reportStep} decides.
 */
export type PlanRunReportStep = PlanRunAnalysingStep | PlanRunAwaitingStep | PlanRunRefutingStep;

export type PlanVerdict = z.infer<typeof PlanVerdictSchema>;

export type PlanReview = z.infer<typeof PlanReviewSchema>;

/**
 * Defines a plan item with the verdict it was given.
 */
export interface PlanOutcome {
  readonly item: PlanItem;
  readonly verdict: PlanVerdict;
}

/**
 * Defines an outcome whose proposed verdict a refuting agent refuted, with the agent's reason.
 */
export interface PlanRefutedOutcome extends PlanOutcome {
  readonly reason: string;
}

/**
 * Defines a confirmed partial outcome that a sync splits, with its landed and remaining parts and
 * the landed pull requests its landing note names.
 */
export interface PlanSplitOutcome extends PlanOutcome {
  readonly landed: string;
  readonly landedPullRequests: readonly number[];
  readonly remaining: string;
}

/**
 * Defines a confirmed tick that a sync applies, with the landed pull requests its landing note
 * names.
 */
export interface PlanTickOutcome extends PlanOutcome {
  readonly landedPullRequests: readonly number[];
}

/**
 * Defines a partial outcome held back from a split, with the reason it is held.
 */
export interface PlanHeldOutcome extends PlanOutcome {
  readonly hold: PlanPartialHold;
}

/**
 * Defines a run's partial outcomes, sorted by whether a sync splits them.
 */
export interface PlanPartialSort {
  readonly held: readonly PlanHeldOutcome[];
  readonly refuted: readonly PlanRefutedOutcome[];
  readonly split: readonly PlanSplitOutcome[];
}

export interface PlanPartialContext {
  readonly landed: ReadonlySet<number>;
  readonly reviewsById: ReadonlyMap<string, PlanReview>;
}

/**
 * Defines what {@link PlanVerdicts.confirmedBy} confirms a run's verdicts against.
 */
export interface PlanConfirmationOptions {
  readonly attribution: PlanAttribution;
  readonly reviews: readonly PlanReview[];
}

/**
 * Defines a run's outcomes, sorted by what a sync applies and what a report shows.
 *
 * A tick or a partial is kept out of what a sync applies where no commit on the base names any of
 * its pull requests, because the work of a pull request that has not merged is not on the base.
 */
export interface PlanOutcomes {
  readonly heldPartials: readonly PlanHeldOutcome[];
  readonly holds: readonly PlanOutcome[];
  readonly nonCode: readonly PlanOutcome[];
  readonly open: readonly PlanOutcome[];
  readonly partials: readonly PlanSplitOutcome[];
  readonly refutedPartials: readonly PlanRefutedOutcome[];
  readonly refutedTicks: readonly PlanRefutedOutcome[];
  readonly stale: readonly PlanOutcome[];
  readonly staleStatements: readonly PlanStatementOutcome[];
  readonly superseded: readonly PlanOutcome[];
  readonly ticks: readonly PlanTickOutcome[];
  readonly unattributedPartials: readonly PlanOutcome[];
  readonly unattributedTicks: readonly PlanOutcome[];
  readonly unlandedTicks: readonly PlanOutcome[];
  readonly unreviewedTicks: readonly PlanOutcome[];
}

/**
 * Defines a schema that parses an agent's output file into its contents.
 */
export type PlanVerdictFileSchema<T> = z.ZodType<T, z.ZodTypeDef, unknown>;

/**
 * Defines which of a run's output files is parsed, and the schema it is parsed with.
 */
export interface PlanVerdictFileOptions<T> {
  readonly fileIndex: number;
  readonly schema: PlanVerdictFileSchema<T>;
}

/**
 * Defines the judging output texts {@link PlanVerdicts.parse} parses and the plan it resolves
 * their verdicts against.
 */
export interface PlanVerdictsOptions {
  readonly plan: Plan;
  readonly texts: readonly string[];
}

/**
 * Defines what a {@link PlanAnalysis} briefs the analyst on, with the run's outcomes where the run
 * judged the plan's items.
 */
export interface PlanAnalysisOptions {
  readonly facts: PlanFacts;
  readonly outcomes?: PlanOutcomes;
  readonly plan: Plan;
}

export type PlanAnalysisVerdict = z.infer<typeof PlanAnalysisFileSchema>;

export type PlanAnalysisRelated = z.infer<typeof PlanAnalysisRelatedSchema>;

export type PlanAnalysisCoverage = z.infer<typeof PlanAnalysisCoverageSchema>;

export type PlanAnalysisReorganization = z.infer<typeof PlanAnalysisReorganizationSchema>;

export type PlanAnalysisSplit = z.infer<typeof PlanAnalysisSplitSchema>;

export type PlanAnalysisFlagged = z.infer<typeof PlanAnalysisFlaggedSchema>;

export type PlanAnalysisReference = z.infer<typeof PlanAnalysisReferenceSchema>;

export type PlanAnalysisNext = z.infer<typeof PlanAnalysisNextSchema>;

/**
 * Defines an issue an analysis verdict proposes to file for open items of a page.
 */
export type PlanAnalysisCoverageIssue = PlanAnalysisCoverage['issues'][number];

/**
 * Defines a new issue a split moves acceptance criteria of the split issue into.
 */
export type PlanAnalysisRemainderIssue = PlanAnalysisSplit['remainder'][number];

/**
 * Defines an issue an analysis verdict proposes, apart from the items or criteria it takes.
 */
export type PlanAnalysisProposedIssue = Omit<PlanAnalysisRemainderIssue, 'criteria'>;

/**
 * Defines an open issue as an analysis brief lists it, with its acceptance criteria and the open
 * pull requests set to close it.
 */
export interface PlanAnalysisIssue {
  readonly closers: readonly number[];
  readonly criteria: readonly string[];
  readonly issue: PlanGatheredIssue;
}

/**
 * Defines the path to the field of an analysis verdict that a refusal is about.
 */
export type PlanAnalysisPath = (number | string)[];

/**
 * Defines a reason an analysis verdict is refused, with the field it is about.
 */
export interface PlanAnalysisRefusal {
  readonly message: string;
  readonly path: PlanAnalysisPath;
}

/**
 * Defines what the checks of a split an analysis verdict proposes read.
 */
export interface PlanAnalysisSplitContext {
  readonly analysed: PlanAnalysisIssue;
  readonly path: PlanAnalysisPath;
  readonly placed: ReadonlySet<number>;
}

/**
 * Defines what the checks of a plan reference a split repoints read.
 */
export interface PlanAnalysisReferenceContext {
  readonly pages: ReadonlySet<string>;
  readonly path: PlanAnalysisPath;
  readonly reference: PlanAnalysisReference;
  readonly split: PlanAnalysisSplit;
}
