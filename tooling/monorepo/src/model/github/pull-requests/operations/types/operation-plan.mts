import type {
  IOperationUnits,
  OperationRequest,
  OperationUnitJson,
  OperationUnitKey,
  OperationUnitsOptions,
} from './operation-units.mts';
import type { ISlotFill } from './slot-fill.mts';
import type { BranchCoordinationEventInput } from '../../../../claude/sessions/index.mts';
import type { ReviewParallelMode } from '../../../reviews/classifications/constants.mts';
import type { ParallelReviewModeSource } from '../../../reviews/parallel/constants.mts';
import type {
  IParallelReviewPlan,
  ParallelLimitsInputs,
  ParallelLimitsOverrides,
} from '../../../reviews/parallel/types.mts';
import type {
  OperationCapUnits,
  OperationQueueReasonKind,
  OperationStatus,
} from '../constants.mts';
import type { OperationUnit } from '../operation-unit.mts';
import type { DateTime } from 'luxon';

/**
 * Defines the limits a run sets in place of the configured parallel settings.
 */
export type OperationPlanLimits = ParallelLimitsOverrides;

/**
 * Defines what an operation plan is built over.
 */
export interface OperationPlanInputs
  extends Omit<OperationUnitsOptions, 'readerSlots' | 'running'>, ParallelLimitsInputs {
  /**
   * The time a running unit's silence is measured against.
   */
  readonly now: DateTime<true>;
  readonly reviews: IParallelReviewPlan | null;
  readonly running: readonly RunningOperationRequest[];
}

/**
 * Defines an operation request whose unit is already running, with the time it started.
 */
export interface RunningOperationRequest extends OperationRequest {
  /**
   * The time the unit started, from which its silence is measured unless its session was active
   * later.
   */
  readonly startedAt: DateTime<true>;
}

/**
 * Defines a pull request an operation plan names, with the session that owns its work.
 */
export interface OperationPullRequest {
  readonly number: number;
  /**
   * The name of the session that owns the pull request's work, or null where none does.
   */
  readonly owner: null | string;
}

/**
 * Defines a coordination event an operation plan gives for a session, with the branch it is
 * recorded on.
 */
export interface OperationOwnershipEvent {
  readonly branch: string;
  readonly event: BranchCoordinationEventInput;
}

/**
 * Defines a running unit as the plan's JSON prints it, with whether it has been silent for its
 * unit's stall limit.
 */
export type RunningOperationJson = OperationUnitJson & {
  readonly stalled: boolean;
};

/**
 * Defines what a queued unit waits for, with each unit it names given as `Unit`.
 *
 * @template Unit The form a unit takes: the unit itself, or its key in the plan's JSON.
 */
export type OperationQueueReason<Unit = OperationUnit> =
  | {
      /**
       * The slots that were free when the unit did not fit.
       */
      readonly free: number;
      readonly kind: typeof OperationQueueReasonKind.Cap;
      readonly units?: never;
      readonly writer?: never;
    }
  | {
      readonly free?: never;
      readonly kind: typeof OperationQueueReasonKind.Behind;
      readonly units?: never;
      readonly writer?: never;
    }
  | {
      readonly free?: never;
      readonly kind: typeof OperationQueueReasonKind.WaitsOn;
      /**
       * The unfinished units the unit waits on.
       */
      readonly units: readonly Unit[];
      readonly writer?: never;
    }
  | {
      readonly free?: never;
      readonly kind: typeof OperationQueueReasonKind.Writer;
      readonly units?: never;
      /**
       * The writing unit that holds the pull request.
       */
      readonly writer: Unit;
    };

/**
 * Defines the place an operation plan gives one requested unit.
 */
export type ScheduledOperation =
  | {
      /**
       * The login of the pull request's author.
       */
      readonly author: string;
      readonly beside?: never;
      readonly reason?: never;
      readonly status: typeof OperationStatus.Refused;
      readonly unit: OperationUnit;
    }
  | {
      readonly author?: never;
      /**
       * The names of the other sessions writing on the unit's pull request, none where the unit
       * reads or no other session writes.
       */
      readonly beside: readonly string[];
      readonly reason: OperationQueueReason;
      readonly status: typeof OperationStatus.Queued;
      readonly unit: OperationUnit;
    }
  | {
      readonly author?: never;
      /**
       * The names of the other sessions writing on the unit's pull request, none where the unit
       * reads or no other session writes.
       */
      readonly beside: readonly string[];
      readonly reason?: never;
      readonly status: typeof OperationStatus.Start;
      readonly unit: OperationUnit;
    };

/**
 * Defines the place an operation plan gives a queued unit.
 */
export type QueuedOperation = Extract<
  ScheduledOperation,
  { readonly status: typeof OperationStatus.Queued }
>;

/**
 * Defines the entries of an operation plan so far, with the slot fill they leave.
 */
export interface OperationSchedule {
  readonly entries: readonly ScheduledOperation[];
  readonly fill: ISlotFill<OperationUnit>;
}

/**
 * Defines what a queued unit waits for as the plan's JSON prints it, with each unit named by its
 * key.
 */
export type OperationQueueReasonJson = OperationQueueReason<OperationUnitKey>;

/**
 * Defines the place an operation plan gives one requested unit, as the plan's JSON prints it.
 */
export type ScheduledOperationJson = OperationUnitJson &
  (
    | {
        /**
         * The login of the pull request's author.
         */
        readonly author: string;
        readonly beside?: never;
        readonly reason?: never;
        readonly status: typeof OperationStatus.Refused;
      }
    | {
        readonly author?: never;
        /**
         * The names of the other sessions writing on the unit's pull request, none where the unit
         * reads or no other session writes.
         */
        readonly beside: readonly string[];
        readonly reason: OperationQueueReasonJson;
        readonly status: typeof OperationStatus.Queued;
      }
    | {
        readonly author?: never;
        /**
         * The names of the other sessions writing on the unit's pull request, none where the unit
         * reads or no other session writes.
         */
        readonly beside: readonly string[];
        readonly reason?: never;
        readonly status: typeof OperationStatus.Start;
      }
  );

/**
 * Defines the lines of the plan's text under each {@link OperationStatus}.
 */
export type OperationSections = Readonly<Record<OperationStatus, readonly string[]>>;

/**
 * Defines what a slot cap counts.
 */
export type OperationCapUnit = (typeof OperationCapUnits)[ReviewParallelMode];

/**
 * Defines a schedule of requested pull request operations under a slot cap, with the ownership
 * events a session records for it.
 */
export interface IOperationPlan {
  /**
   * The most slots the running units take at once.
   */
  readonly cap: number;
  /**
   * The unit the cap counts in, sessions or subagents.
   */
  readonly capUnit: OperationCapUnit;
  /**
   * The place given each requested unit, in the order the units start.
   */
  readonly entries: readonly ScheduledOperation[];
  /**
   * The plan as JSON.
   */
  readonly json: string;
  /**
   * The session cap the run sets, or the configured one where the run sets none.
   */
  readonly maxSessions: number;
  /**
   * The parallel mode the run sets, or the configured one where the run sets none.
   */
  readonly mode: ReviewParallelMode;
  /**
   * The source of the parallel mode, the run or the config.
   */
  readonly modeSource: ParallelReviewModeSource;
  /**
   * Resolves the events that record `session` taking or releasing the plan's pull requests, each
   * with its branch.
   */
  ownershipEventsOf(session: string): readonly OperationOwnershipEvent[];
  /**
   * The pull requests the requested, refused and running units name, each with its owner.
   */
  readonly pullRequests: readonly OperationPullRequest[];
  /**
   * The running units silent for at least the stall minutes of their kind.
   */
  readonly stalled: readonly OperationUnit[];
  /**
   * The subagent cap in force, the lower of the run's or the configured cap and the harness's.
   */
  readonly subagentCap: number;
  /**
   * The plan as text.
   */
  readonly text: string;
  /**
   * The units the plan schedules.
   */
  readonly units: IOperationUnits;
}
