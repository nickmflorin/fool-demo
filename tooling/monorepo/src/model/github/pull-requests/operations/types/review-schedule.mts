import type { IOperationPlan } from './operation-plan.mts';
import type {
  IParallelReviewPlan,
  ParallelReviewPlanRecord,
  ParallelReviewReaderQueue,
} from '../../../reviews/parallel/types.mts';

/**
 * Defines what a {@link IReviewSchedule} is resolved from.
 */
export interface ReviewScheduleInputs {
  readonly plan: IOperationPlan;
  readonly reviews: IParallelReviewPlan;
}

/**
 * Defines the reviews of an operation plan split into the pull requests whose reviews start and
 * those whose reviews wait.
 */
export interface ReviewSchedulePlacement {
  readonly started: readonly number[];
  readonly waiting: readonly number[];
}

/**
 * Defines the review entries of an operation plan placed by their status, with the pull requests
 * whose reviews are barred from starting for a reason other than the cap and those whose reviews
 * may start.
 */
export interface ReviewScheduleEntryPlacement extends ReviewSchedulePlacement {
  readonly barred: readonly number[];
  readonly startable: readonly number[];
}

/**
 * Describes a review schedule as its JSON prints it.
 */
export interface ReviewScheduleRecord extends ParallelReviewPlanRecord {
  readonly initial: readonly number[];
  readonly readerQueue: ParallelReviewReaderQueue;
  readonly waiting: readonly number[];
}

/**
 * Defines which reviews of an operation plan start and which wait, and which of their readers
 * start, which wait and which are held.
 */
export interface IReviewSchedule {
  readonly json: string;
  readonly readerQueue: ParallelReviewReaderQueue;
  readonly started: ReadonlySet<number>;
  readonly text: string;
  /**
   * The pull requests whose reviews wait, in plan order, each listed once even where both its
   * review and its re-review wait.
   */
  readonly waiting: readonly number[];
}
