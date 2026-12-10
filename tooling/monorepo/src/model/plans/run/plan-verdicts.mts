import type { Result } from '@tooling/lib/errors';
import { parseJson } from '@tooling/lib/parse-json';

import type {
  PlanConfirmationOptions,
  PlanFilesRead,
  PlanOutcome,
  PlanOutcomes,
  PlanPartialContext,
  PlanPartialSort,
  PlanReview,
  PlanReviewsRead,
  PlanRunFile,
  PlanStatementOutcome,
  PlanVerdict,
  PlanVerdictFileOptions,
  PlanVerdictFileSchema,
  PlanVerdictFilesOptions,
  PlanVerdictsOptions,
  PlanVerdictsRead,
} from './types.mts';
import type { PlanStatementVerdictKind } from '../../../config/plans.mts';
import type { Plan } from '../document/index.mts';

import {
  PlanPartialHold,
  PlanStatementVerdictKinds,
  PlanVerdictKind,
  PlanVerdictKinds,
} from '../../../config/plans.mts';
import { Lazy } from '../../base/index.mts';
import { PlanLandingsError } from '../facts/index.mts';

import { PlanVerdictsError } from './errors.mts';
import { PlanJudgeFileSchema, PlanRefuteFileSchema } from './schemas.mts';

/**
 * Resolves the verdicts judging agents returned against a plan's items and statements, and sorts
 * them into outcomes once the refuting reviews are in.
 */
export class PlanVerdicts {
  readonly #plan: Plan;
  readonly #verdicts: readonly PlanVerdict[];
  readonly #judged = new Lazy((): readonly PlanOutcome[] =>
    this.#verdicts.flatMap(verdict => {
      const item = this.#plan.item(verdict.id);
      return item === null ? [] : [{ item, verdict }];
    }),
  );
  readonly #statementOutcomes = new Lazy((): readonly PlanStatementOutcome[] =>
    this.#verdicts.flatMap(verdict => {
      const statement = this.#plan.statement(verdict.id);
      return statement !== null &&
        PlanStatementVerdictKinds.includes(verdict.verdict as PlanStatementVerdictKind)
        ? [{ statement, verdict }]
        : [];
    }),
  );

  private constructor(plan: Plan, verdicts: readonly PlanVerdict[]) {
    this.#plan = plan;
    this.#verdicts = [...new Map(verdicts.map(verdict => [verdict.id, verdict])).values()];
  }

  public get mismatched(): readonly PlanOutcome[] {
    return this.#judged.value.filter(
      outcome => PlanVerdictKinds[outcome.verdict.verdict].judges !== outcome.item.state,
    );
  }

  public get proposedPartials(): readonly PlanOutcome[] {
    return this.#ofKind(PlanVerdictKind.Partial);
  }

  public get proposedStale(): readonly PlanOutcome[] {
    return this.#ofKind(PlanVerdictKind.Stale);
  }

  public get proposedTicks(): readonly PlanOutcome[] {
    return this.#ofKind(PlanVerdictKind.Done);
  }

  public get unknownIds(): readonly string[] {
    return this.#verdicts.flatMap(verdict =>
      this.#plan.item(verdict.id) === null && this.#plan.statement(verdict.id) === null
        ? [verdict.id]
        : [],
    );
  }

  public get verdicts(): readonly PlanVerdict[] {
    return this.#verdicts;
  }

  static #byAttribution(outcomes: readonly PlanOutcome[]): Map<boolean, PlanOutcome[]> {
    return Map.groupBy(outcomes, outcome => outcome.verdict.pullRequests.length > 0);
  }

  static #fileOf<T>(
    text: string,
    { fileIndex, schema }: PlanVerdictFileOptions<T>,
  ): Result<T, PlanVerdictsError> {
    const json = parseJson(text);
    if (json.error !== undefined) {
      return {
        error: new PlanVerdictsError({ cause: json.error, detail: json.error.message, fileIndex }),
      };
    }
    const parsed = schema.safeParse(json.data);
    return parsed.success
      ? { data: parsed.data }
      : {
          error: new PlanVerdictsError({
            cause: parsed.error,
            detail: parsed.error.message,
            fileIndex,
          }),
        };
  }

  static #filesOf<T>(
    texts: readonly string[],
    schema: PlanVerdictFileSchema<T>,
  ): Result<readonly T[], PlanVerdictsError> {
    const files = texts.map((text, fileIndex) => PlanVerdicts.#fileOf(text, { fileIndex, schema }));
    const failure = files.find(file => file.error !== undefined)?.error;
    const data = files.flatMap(file => (file.error === undefined ? [file.data] : []));
    return failure === undefined ? { data } : { error: failure };
  }

  static #held(outcome: PlanOutcome, hold: PlanPartialHold): PlanPartialSort {
    return { held: [{ ...outcome, hold }], refuted: [], split: [] };
  }

  static #landedIn({ verdict }: PlanOutcome, landed: ReadonlySet<number>): number[] {
    return verdict.pullRequests.filter(number => landed.has(number));
  }

  static #partialOf(outcome: PlanOutcome, context: PlanPartialContext): PlanPartialSort {
    const review = context.reviewsById.get(outcome.item.id);
    if (review === undefined) {
      return PlanVerdicts.#held(outcome, PlanPartialHold.Unreviewed);
    }
    if (review.refuted) {
      return { held: [], refuted: [{ ...outcome, reason: review.reason }], split: [] };
    }
    const landedPullRequests = PlanVerdicts.#landedIn(outcome, context.landed);
    if (landedPullRequests.length === 0) {
      return PlanVerdicts.#held(outcome, PlanPartialHold.Unlanded);
    }
    const landed = outcome.verdict.landed?.trim() ?? '';
    const remaining = outcome.verdict.remaining?.trim() ?? '';
    return landed === '' || remaining === ''
      ? PlanVerdicts.#held(outcome, PlanPartialHold.MissingText)
      : { held: [], refuted: [], split: [{ ...outcome, landed, landedPullRequests, remaining }] };
  }

  static #readOf<T>(
    files: readonly PlanRunFile[],
    schema: PlanVerdictFileSchema<T>,
  ): PlanFilesRead<T> {
    const reads = files.map(({ file, text }, fileIndex) => ({
      file,
      result: text === null ? null : PlanVerdicts.#fileOf(text, { fileIndex, schema }),
    }));
    return {
      accepted: reads.flatMap(({ result }) =>
        result === null || result.error !== undefined ? [] : [result.data],
      ),
      missingFiles: reads.flatMap(({ file, result }) => (result === null ? [file] : [])),
      refusedFiles: reads.flatMap(({ file, result }) =>
        result?.error === undefined ? [] : [{ detail: result.error.detail, file }],
      ),
    };
  }

  #ofKind(kind: PlanVerdictKind): readonly PlanOutcome[] {
    return this.#judged.value.filter(
      outcome =>
        outcome.verdict.verdict === kind && PlanVerdictKinds[kind].judges === outcome.item.state,
    );
  }

  public static parse({
    plan,
    texts,
  }: PlanVerdictsOptions): Result<PlanVerdicts, PlanVerdictsError> {
    const files = PlanVerdicts.#filesOf(texts, PlanJudgeFileSchema);
    return files.error === undefined
      ? {
          data: new PlanVerdicts(
            plan,
            files.data.flatMap(file => file.verdicts),
          ),
        }
      : { error: files.error };
  }

  public static parseReviews(
    texts: readonly string[],
  ): Result<readonly PlanReview[], PlanVerdictsError> {
    const files = PlanVerdicts.#filesOf(texts, PlanRefuteFileSchema);
    return files.error === undefined
      ? { data: files.data.flatMap(file => file.reviews) }
      : { error: files.error };
  }

  public static read({ files, plan }: PlanVerdictFilesOptions): PlanVerdictsRead {
    const { accepted, missingFiles, refusedFiles } = PlanVerdicts.#readOf(
      files,
      PlanJudgeFileSchema,
    );
    return {
      missingFiles,
      refusedFiles,
      verdicts: new PlanVerdicts(
        plan,
        accepted.flatMap(file => file.verdicts),
      ),
    };
  }

  public static readReviews(files: readonly PlanRunFile[]): PlanReviewsRead {
    const { accepted, missingFiles, refusedFiles } = PlanVerdicts.#readOf(
      files,
      PlanRefuteFileSchema,
    );
    return { missingFiles, refusedFiles, reviews: accepted.flatMap(file => file.reviews) };
  }

  public confirmedBy({
    attribution,
    reviews,
  }: PlanConfirmationOptions): Result<PlanOutcomes, PlanLandingsError> {
    const reviewsById = new Map(reviews.map(review => [review.id, review]));
    const ticks = PlanVerdicts.#byAttribution(this.#ofKind(PlanVerdictKind.Done));
    const partials = PlanVerdicts.#byAttribution(this.#ofKind(PlanVerdictKind.Partial));
    const stale = this.#ofKind(PlanVerdictKind.Stale);
    const attributedTicks = ticks.get(true) ?? [];
    const attributedPartials = partials.get(true) ?? [];
    const proposals = [...attributedTicks, ...stale];

    const isConfirmed = (outcome: PlanOutcome): boolean =>
      reviewsById.get(outcome.item.id)?.refuted === false;

    const landings = attribution.landedAmong(
      [...attributedTicks, ...attributedPartials].flatMap(outcome =>
        isConfirmed(outcome) ? outcome.verdict.pullRequests : [],
      ),
    );
    if (landings.error !== undefined) {
      return {
        error: new PlanLandingsError({ cause: landings.error, detail: landings.error.message }),
      };
    }
    const context = { landed: landings.data, reviewsById };
    const unsorted: PlanPartialSort = { held: [], refuted: [], split: [] };
    const partialSort = attributedPartials.reduce((sorting, outcome) => {
      const { held, refuted, split } = PlanVerdicts.#partialOf(outcome, context);
      return {
        held: [...sorting.held, ...held],
        refuted: [...sorting.refuted, ...refuted],
        split: [...sorting.split, ...split],
      };
    }, unsorted);

    const ticksByLanding = Map.groupBy(
      attributedTicks.flatMap(outcome =>
        isConfirmed(outcome)
          ? [
              {
                ...outcome,
                landedPullRequests: PlanVerdicts.#landedIn(outcome, context.landed),
              },
            ]
          : [],
      ),
      tick => tick.landedPullRequests.length > 0,
    );
    return {
      data: {
        heldPartials: partialSort.held,
        holds: this.#ofKind(PlanVerdictKind.Holds),
        nonCode: this.#ofKind(PlanVerdictKind.NonCode),
        open: this.#ofKind(PlanVerdictKind.Open),
        partials: partialSort.split,
        refutedPartials: partialSort.refuted,
        refutedTicks: proposals.flatMap(outcome => {
          const review = reviewsById.get(outcome.item.id);
          return review?.refuted === true ? [{ ...outcome, reason: review.reason }] : [];
        }),
        stale: stale.filter(isConfirmed),
        staleStatements: this.#statementOutcomes.value.filter(
          outcome => outcome.verdict.verdict === PlanVerdictKind.Stale,
        ),
        superseded: this.#ofKind(PlanVerdictKind.Superseded),
        ticks: ticksByLanding.get(true) ?? [],
        unattributedPartials: partials.get(false) ?? [],
        unattributedTicks: ticks.get(false) ?? [],
        unlandedTicks: ticksByLanding.get(false) ?? [],
        unreviewedTicks: proposals.filter(outcome => !reviewsById.has(outcome.item.id)),
      },
    };
  }

  public notJudged(ids: readonly string[]): readonly string[] {
    const judged = new Set([
      ...this.#verdicts.flatMap(verdict =>
        this.#plan.statement(verdict.id) === null ? [verdict.id] : [],
      ),
      ...this.#statementOutcomes.value.map(outcome => outcome.verdict.id),
    ]);
    return ids.filter(id => !judged.has(id));
  }
}
