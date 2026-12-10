import type { Result } from '@tooling/lib/errors';
import { parseJson } from '@tooling/lib/parse-json';

import type { PlanBatch } from './plan-batch.mts';
import type {
  PlanAnalysisState,
  PlanFileGaps,
  PlanReportRun,
  PlanRunAnalysingStep,
  PlanRunAnalysisOptions,
  PlanRunBatch,
  PlanRunBatchesOptions,
  PlanRunData,
  PlanRunEvaluateOptions,
  PlanRunFile,
  PlanRunFileReader,
  PlanRunJudgeOptions,
  PlanRunRefuteBatch,
  PlanRunRefuteOptions,
  PlanRunReportStep,
  PlanRunSettings,
  PlanRunStartOptions,
  PlanRunVerdictsOptions,
  PlanVerdictsRead,
} from './types.mts';
import type { IPlanTree, PlanReadError } from '../document/index.mts';
import type { PlanLandingsError } from '../facts/index.mts';

import { PlanRunStep } from '../../../config/plans.mts';
import { findingsOf } from '../../rules/review-engine.mts';
import { Plan, TrailingSlashes } from '../document/index.mts';
import { PlanFacts } from '../facts/index.mts';

import {
  PlanAnalysisStateKind,
  PlanRunReportStepKind,
  PlanRunSettingChecks,
} from './constants.mts';
import { PlanRunError } from './errors.mts';
import { PlanAnalysis } from './plan-analysis.mts';
import { PlanBatches } from './plan-batches.mts';
import { PlanVerdicts } from './plan-verdicts.mts';
import { PlanRunSchema } from './schemas.mts';

/**
 * Records one run of judging and refuting over a plan, evaluates the output files its agents wrote
 * against the facts and batches the run recorded, and decides which step a report of the run is
 * at.
 */
export class PlanRun {
  public readonly facts: PlanFacts;
  readonly #data: PlanRunData;

  private constructor(data: PlanRunData) {
    this.#data = data;
    this.facts = PlanFacts.of(data.facts);
  }

  public get isFullDepth(): boolean {
    return this.#data.isFullDepth;
  }

  public get planPath(): string {
    return this.#data.planPath;
  }

  static #failure(detail: string, cause: Error): { readonly error: PlanRunError } {
    return { error: new PlanRunError({ cause, detail }) };
  }

  static #filesOf(
    batches: readonly PlanRunBatch[],
    readFile: PlanRunFileReader,
  ): readonly PlanRunFile[] {
    return batches.map(({ outputFile }) => ({ file: outputFile, text: readFile(outputFile) }));
  }

  static #hasGaps({ missingFiles, refusedFiles }: PlanFileGaps): boolean {
    return missingFiles.length > 0 || refusedFiles.length > 0;
  }

  /**
   * Lists each distinct page filter of a set once, a phase number written as its phase id.
   */
  static #normalizedFiltersOf(pageFilters: readonly string[]): string[] {
    return [...new Set(pageFilters.map(filter => Plan.pageFilterOf(filter)))];
  }

  static #recordOf({ briefFile, ids, outputFile }: PlanBatch): PlanRunBatch {
    return { briefFile, ids, outputFile };
  }

  static #refuteRecordsOf({ batches, verdicts }: PlanRunRefuteOptions): PlanRunRefuteBatch[] {
    const proposals = new Map(verdicts.verdicts.map(verdict => [verdict.id, verdict]));
    return batches.map(batch => ({
      ...PlanRun.#recordOf(batch),
      proposals: batch.ids.map(id => {
        const proposal = proposals.get(id);
        if (proposal === undefined) {
          throw new Error(`No proposed verdict for the refuted id ${id}`);
        }
        return proposal;
      }),
    }));
  }

  #analysing(options: PlanRunAnalysisOptions): PlanRunAnalysingStep {
    const analysis = PlanAnalysis.of({
      facts: this.facts,
      outcomes: options.evaluated?.outcomes,
      plan: options.plan,
    });
    return {
      analysis,
      evaluated: options.evaluated,
      kind: PlanRunReportStepKind.Analysing,
      run: new PlanRun({
        ...this.#data,
        analysisFacts: this.#data.facts,
        analysisPartials: analysis.partialLines,
      }),
      state: this.#analysisStateOf(analysis, options),
    };
  }

  #analysisStateOf(
    analysis: PlanAnalysis,
    { evaluated, plan, readFile }: PlanRunAnalysisOptions,
  ): PlanAnalysisState {
    const verdict = analysis.verdictFrom(readFile);
    if (verdict.error === undefined) {
      if (verdict.data === null) {
        return { kind: PlanAnalysisStateKind.Missing };
      }
      return this.#partialsChangedFor(analysis)
        ? { kind: PlanAnalysisStateKind.Stale }
        : { kind: PlanAnalysisStateKind.Valid, verdict: verdict.data };
    }
    if (this.#data.analysisFacts === null) {
      return { error: verdict.error, kind: PlanAnalysisStateKind.Invalid };
    }
    const earlier = PlanAnalysis.of({
      facts: PlanFacts.of(this.#data.analysisFacts),
      outcomes: evaluated?.outcomes,
      plan,
    }).verdictFrom(readFile);
    return earlier.error === undefined
      ? { kind: PlanAnalysisStateKind.Stale }
      : { error: verdict.error, kind: PlanAnalysisStateKind.Invalid };
  }

  #partialsChangedFor(analysis: PlanAnalysis): boolean {
    return (
      this.#data.analysisPartials !== null &&
      JSON.stringify(this.#data.analysisPartials) !== JSON.stringify(analysis.partialLines)
    );
  }

  public static judgeBatchesOf({
    isFullDepth,
    ...options
  }: PlanRunJudgeOptions): readonly PlanBatch[] {
    return isFullDepth ? PlanBatches.of(options).judge : [];
  }

  public static parse(text: string): Result<PlanRun, PlanRunError> {
    const json = parseJson(text);
    if (json.error !== undefined) {
      return PlanRun.#failure(json.error.message, json.error);
    }
    const parsed = PlanRunSchema.safeParse(json.data);
    return parsed.success
      ? { data: new PlanRun(parsed.data) }
      : PlanRun.#failure(parsed.error.message, parsed.error);
  }

  public static start({
    batches,
    facts,
    isFullDepth,
    pageFilters,
    planPath,
    tickedScope,
  }: PlanRunStartOptions): PlanRun {
    return new PlanRun({
      analysisFacts: null,
      analysisPartials: null,
      facts: facts.toJSON(),
      isFullDepth,
      judge: batches.map(batch => PlanRun.#recordOf(batch)),
      pageFilters: PlanRun.#normalizedFiltersOf(pageFilters),
      planPath,
      refute: [],
      tickedScope,
    });
  }

  public batchesOf({ attribution, plan }: PlanRunBatchesOptions): PlanBatches {
    return PlanBatches.of({
      attribution,
      facts: this.facts,
      plan,
      tickedScope: this.#data.tickedScope,
    });
  }

  public briefsFor(outputFiles: readonly string[]): string[] {
    const awaited = new Set(outputFiles);
    return [...this.#data.judge, ...this.#data.refute].flatMap(({ briefFile, outputFile }) =>
      awaited.has(outputFile) ? [briefFile] : [],
    );
  }

  public conflictsWith(settings: PlanRunSettings): (keyof PlanRunSettings)[] {
    return findingsOf(PlanRunSettingChecks, {
      given: {
        ...settings,
        pageFilters:
          settings.pageFilters === undefined
            ? undefined
            : PlanRun.#normalizedFiltersOf(settings.pageFilters),
      },
      recorded: {
        ...this.#data,
        pageFilters: PlanRun.#normalizedFiltersOf(this.#data.pageFilters),
      },
    });
  }

  public evaluate({
    attribution,
    plan,
    readFile,
  }: PlanRunEvaluateOptions): Result<PlanReportRun, PlanLandingsError> {
    const judged = this.verdictsFrom({ plan, readFile });
    const reviewed = PlanVerdicts.readReviews(PlanRun.#filesOf(this.#data.refute, readFile));
    const confirmed = judged.verdicts.confirmedBy({ attribution, reviews: reviewed.reviews });
    return confirmed.error === undefined
      ? {
          data: {
            batches: this.batchesOf({ attribution, plan }),
            missingFiles: [...judged.missingFiles, ...reviewed.missingFiles],
            outcomes: confirmed.data,
            refusedFiles: [...judged.refusedFiles, ...reviewed.refusedFiles],
            verdicts: judged.verdicts,
          },
        }
      : { error: confirmed.error };
  }

  public isFor(planPath: string): boolean {
    return planPath.replace(TrailingSlashes, '') === this.planPath;
  }

  public planAt(tree: IPlanTree): Result<Plan, PlanReadError> {
    const plan = Plan.at({ path: this.planPath, ref: this.facts.commitId, tree });
    return plan.error === undefined ? { data: this.selectionOf(plan.data) } : plan;
  }

  /**
   * Builds the refuting batches the run's current proposals call for, or returns `null` where they
   * match the refuting batches the run records.
   *
   * Where proposals the run records have since vanished, the result is not `null`, though its
   * batches may be empty.
   */
  public refutationDue(options: PlanRunEvaluateOptions): null | PlanRunRefuteOptions {
    const { verdicts } = this.verdictsFrom(options);
    const refute = { batches: this.batchesOf(options).refuteBatches(verdicts), verdicts };
    return JSON.stringify(PlanRun.#refuteRecordsOf(refute)) === JSON.stringify(this.#data.refute)
      ? null
      : refute;
  }

  public refuting(options: PlanRunRefuteOptions): PlanRun {
    return new PlanRun({ ...this.#data, refute: PlanRun.#refuteRecordsOf(options) });
  }

  public reportStep(options: PlanRunEvaluateOptions): Result<PlanRunReportStep, PlanLandingsError> {
    if (!this.isFullDepth) {
      return { data: this.#analysing(options) };
    }
    const judged = this.verdictsFrom(options);
    if (PlanRun.#hasGaps(judged)) {
      return {
        data: { gaps: judged, kind: PlanRunReportStepKind.Awaiting, step: PlanRunStep.Judge },
      };
    }
    const refute = this.refutationDue(options);
    if (refute !== null) {
      return {
        data: {
          batches: refute.batches,
          kind: PlanRunReportStepKind.Refuting,
          run: this.refuting(refute),
        },
      };
    }
    const evaluated = this.evaluate(options);
    if (evaluated.error !== undefined) {
      return { error: evaluated.error };
    }
    if (PlanRun.#hasGaps(evaluated.data)) {
      return {
        data: {
          gaps: evaluated.data,
          kind: PlanRunReportStepKind.Awaiting,
          step: PlanRunStep.Refute,
        },
      };
    }
    return { data: this.#analysing({ ...options, evaluated: evaluated.data }) };
  }

  public selectionOf(plan: Plan): Plan {
    return plan.selected(this.#data.pageFilters);
  }

  public toJSON(): PlanRunData {
    return this.#data;
  }

  public verdictsFrom({ plan, readFile }: PlanRunVerdictsOptions): PlanVerdictsRead {
    return PlanVerdicts.read({ files: PlanRun.#filesOf(this.#data.judge, readFile), plan });
  }

  public withFacts(facts: PlanFacts): PlanRun {
    return new PlanRun({ ...this.#data, facts: facts.toJSON() });
  }
}
