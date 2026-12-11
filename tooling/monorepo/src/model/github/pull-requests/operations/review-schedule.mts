import type { OperationUnit } from './operation-unit.mts';
import type {
  IReviewSchedule,
  QueuedOperation,
  ReviewScheduleEntryPlacement,
  ReviewScheduleInputs,
  ReviewSchedulePlacement,
  ReviewScheduleRecord,
  ScheduledOperation,
} from './types/index.mts';
import type {
  ParallelReviewPlacement,
  ParallelReviewReaderQueue,
} from '../../reviews/parallel/types.mts';

import { PullRequestOperation } from '../../../../config/pull-requests/orchestration.mts';
import { Lazy } from '../../../base/lazy.mts';
import { Model } from '../../../base/model.mts';
import { ParallelReviewShape } from '../../reviews/parallel/constants.mts';

import {
  OperationAbsentWord,
  OperationKind,
  OperationQueueReasonKind,
  OperationStatus,
} from './constants.mts';

/**
 * Resolves the reviews' place in an operation plan: which reviews start and which wait, and which
 * of their readers start, which wait and which are held.
 */
export class ReviewSchedule extends Model<ReviewScheduleInputs> implements IReviewSchedule {
  readonly #entryPlacement = new Lazy(
    (): ReviewScheduleEntryPlacement =>
      this.raw.plan.entries.reduce<ReviewScheduleEntryPlacement>(
        (placement, entry) => ReviewSchedule.#placedOf(placement, entry),
        { barred: [], startable: [], started: [], waiting: [] },
      ),
  );
  readonly #placement = new Lazy((): ReviewSchedulePlacement => {
    switch (this.raw.reviews.shape) {
      case ParallelReviewShape.Agents:
      case ParallelReviewShape.Sessions:
      case ParallelReviewShape.Single: {
        const started = new Set(this.#entryPlacement.value.started);
        return {
          started: Array.from(started),
          waiting: Array.from(
            new Set(this.#entryPlacement.value.waiting.filter(number => !started.has(number))),
          ),
        };
      }
      case ParallelReviewShape.Pool:
        return this.#pooledPlacement();
    }
  });
  readonly #queuePlacement = new Lazy((): ParallelReviewPlacement => {
    const startable = new Set(this.#entryPlacement.value.startable);
    return {
      barred: new Set(this.#entryPlacement.value.barred.filter(number => !startable.has(number))),
      occupiedSlots: this.raw.plan.units.running.reduce(
        (total, unit) => total + ReviewSchedule.#occupiedSlotsOf(unit),
        0,
      ),
      started: new Set(this.#entryPlacement.value.started),
    };
  });
  readonly #readerQueue = new Lazy(
    (): ParallelReviewReaderQueue => this.raw.reviews.readerQueueOf(this.#queuePlacement.value),
  );
  readonly #record = new Lazy(
    (): ReviewScheduleRecord => ({
      ...this.raw.reviews.record,
      initial: this.#placement.value.started,
      readerQueue: this.readerQueue,
      waiting: this.waiting,
    }),
  );
  readonly #started = new Lazy((): Set<number> => new Set(this.#placement.value.started));
  readonly #text = new Lazy((): string =>
    [
      this.raw.reviews.text,
      `start now: ${ReviewSchedule.#listOf(this.#placement.value.started.map(String))}`,
      `waiting, in order: ${ReviewSchedule.#listOf(this.waiting.map(String))}`,
      `readers now: ${this.#readersOf(this.readerQueue.now)}`,
      `readers waiting, in order: ${this.#readersOf(this.readerQueue.waiting)}`,
      `readers held: ${this.#readersOf(this.readerQueue.held)}`,
    ].join('\n'),
  );

  private constructor(inputs: ReviewScheduleInputs) {
    super(inputs);
  }

  public get json(): string {
    return JSON.stringify(this.#record.value, null, 2);
  }

  public get readerQueue(): ParallelReviewReaderQueue {
    return this.#readerQueue.value;
  }

  public get started(): ReadonlySet<number> {
    return this.#started.value;
  }

  public get text(): string {
    return this.#text.value;
  }

  public get waiting(): readonly number[] {
    return this.#placement.value.waiting;
  }

  static #listOf(items: readonly string[]): string {
    return items.length === 0 ? OperationAbsentWord : items.join(', ');
  }

  static #occupiedSlotsOf(unit: OperationUnit): number {
    switch (unit.kind) {
      case OperationKind.Reading:
        return 0;
      case OperationKind.Writing:
        return unit.slots;
    }
  }

  static #placedOf(
    placement: ReviewScheduleEntryPlacement,
    entry: ScheduledOperation,
  ): ReviewScheduleEntryPlacement {
    switch (entry.unit.operation) {
      case PullRequestOperation.Address:
      case PullRequestOperation.FixCi:
      // <--- DEMO ONLY ---> implement: an issue-implementing unit on the status board, for unattended runs
      case PullRequestOperation.Implement:
      case PullRequestOperation.Land:
      case PullRequestOperation.Rebase:
      case PullRequestOperation.Restack:
      case PullRequestOperation.Verify:
        return placement;
      case PullRequestOperation.ReReview:
      case PullRequestOperation.Review:
        return ReviewSchedule.#reviewPlacedOf(placement, entry);
    }
  }

  static #queuedPlacedOf(
    placement: ReviewScheduleEntryPlacement,
    { reason, unit }: QueuedOperation,
  ): ReviewScheduleEntryPlacement {
    switch (reason.kind) {
      case OperationQueueReasonKind.Behind:
      case OperationQueueReasonKind.Cap:
        return {
          ...placement,
          startable: [...placement.startable, unit.pullRequest],
          waiting: [...placement.waiting, unit.pullRequest],
        };
      case OperationQueueReasonKind.WaitsOn:
      case OperationQueueReasonKind.Writer:
        return {
          ...placement,
          barred: [...placement.barred, unit.pullRequest],
          waiting: [...placement.waiting, unit.pullRequest],
        };
    }
  }

  static #reviewPlacedOf(
    placement: ReviewScheduleEntryPlacement,
    entry: ScheduledOperation,
  ): ReviewScheduleEntryPlacement {
    switch (entry.status) {
      case OperationStatus.Queued:
        return ReviewSchedule.#queuedPlacedOf(placement, entry);
      case OperationStatus.Refused:
        return { ...placement, barred: [...placement.barred, entry.unit.pullRequest] };
      case OperationStatus.Start:
        return {
          ...placement,
          startable: [...placement.startable, entry.unit.pullRequest],
          started: [...placement.started, entry.unit.pullRequest],
        };
    }
  }

  #pooledPlacement(): ReviewSchedulePlacement {
    const readersNow = new Set(this.readerQueue.now);
    const readersWaiting = new Set(this.readerQueue.waiting);
    return this.raw.reviews.units.reduce<ReviewSchedulePlacement>(
      (placement, { number, readers }) => {
        if (this.#queuePlacement.value.barred.has(number)) {
          return placement;
        }
        if (readers.some(name => readersNow.has(name))) {
          return { ...placement, started: [...placement.started, number] };
        }
        if (readers.some(name => readersWaiting.has(name))) {
          return { ...placement, waiting: [...placement.waiting, number] };
        }
        return placement;
      },
      { started: [], waiting: [] },
    );
  }

  #readersOf(names: readonly string[]): string {
    return ReviewSchedule.#listOf(names.map(name => this.raw.reviews.readerLabelOf(name)));
  }

  public static of(inputs: ReviewScheduleInputs): ReviewSchedule {
    return new ReviewSchedule(inputs);
  }
}
