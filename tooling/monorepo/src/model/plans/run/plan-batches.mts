import type { PlanVerdicts } from './plan-verdicts.mts';
import type {
  PlanBatchesOptions,
  PlanBatchOptions,
  PlanJudgeEntry,
  PlanVerdict,
} from './types.mts';
import type { PlanItem } from '../document/index.mts';

import {
  PlanJudgeBatchSize,
  PlanPathState,
  PlanRunStep,
  PlanTickedScope,
} from '../../../config/plans.mts';
import { Lazy } from '../../base/index.mts';

import { PlanBatch } from './plan-batch.mts';

/**
 * Divides a plan's judged entries into judging batches page by page, and its proposed ticks,
 * partials and stale verdicts into refuting batches.
 */
export class PlanBatches {
  readonly #options: PlanBatchesOptions;
  readonly #judge = new Lazy((): readonly PlanBatch[] =>
    this.#batchesOf({
      entries: this.#options.plan.workPages.flatMap(page => [
        ...page.items.flatMap(item => (this.#isJudged(item) ? [{ item }] : [])),
        ...this.#options.plan.statements.flatMap(statement =>
          statement.page === page ? [{ statement }] : [],
        ),
      ]),
      proposals: new Map<string, PlanVerdict>(),
      step: PlanRunStep.Judge,
    }),
  );

  private constructor(options: PlanBatchesOptions) {
    this.#options = options;
  }

  public get judge(): readonly PlanBatch[] {
    return this.#judge.value;
  }

  public get judgedIds(): readonly string[] {
    return this.#judge.value.flatMap(batch => batch.ids);
  }

  static #pageOf(entry: PlanJudgeEntry): string {
    return entry.statement === undefined ? entry.item.pagePath : entry.statement.page.relativePath;
  }

  #batchesOf({
    entries,
    proposals,
    step,
  }: Pick<PlanBatchOptions, 'entries' | 'proposals' | 'step'>): readonly PlanBatch[] {
    const pages = [...new Set(entries.map(entry => PlanBatches.#pageOf(entry)))];
    return pages
      .flatMap(page => {
        const onPage = entries.filter(entry => PlanBatches.#pageOf(entry) === page);
        return Array.from({ length: Math.ceil(onPage.length / PlanJudgeBatchSize) }, (_, chunk) =>
          onPage.slice(chunk * PlanJudgeBatchSize, (chunk + 1) * PlanJudgeBatchSize),
        );
      })
      .map((chunk, index) =>
        PlanBatch.of({
          attribution: this.#options.attribution,
          entries: chunk,
          facts: this.#options.facts,
          index: index + 1,
          proposals,
          step,
        }),
      );
  }

  #isJudged(item: PlanItem): boolean {
    if (!item.isChecked) {
      return !item.isSuperseded;
    }
    switch (this.#options.tickedScope) {
      case PlanTickedScope.All:
        return true;
      case PlanTickedScope.None:
        return false;
      case PlanTickedScope.Suspect:
        return item.namedPaths
          .map(path => this.#options.facts.pathState(path))
          .some(state => state === PlanPathState.Missing);
    }
  }

  public static of(options: PlanBatchesOptions): PlanBatches {
    return new PlanBatches(options);
  }

  public refuteBatches(verdicts: PlanVerdicts): readonly PlanBatch[] {
    const outcomes = [
      ...verdicts.proposedTicks,
      ...verdicts.proposedPartials,
      ...verdicts.proposedStale,
    ];
    return this.#batchesOf({
      entries: outcomes.map(({ item }) => ({ item })),
      proposals: new Map(outcomes.map(({ item, verdict }) => [item.id, verdict])),
      step: PlanRunStep.Refute,
    });
  }
}
