import type { PullRequestOperation } from '../../../../../config/pull-requests/orchestration.mts';
import type { PullRequestStateFacts } from '../../state/types.mts';
import type { OperationKind } from '../constants.mts';
import type { OperationUnit } from '../operation-unit.mts';
import type { IStackOrderings, OperationStackPair } from './stack-orderings.mts';

/**
 * Defines one operation requested on one pull request.
 */
export interface OperationRequest {
  /**
   * The head commit of the pull request's base that the request is for, absent where it names none.
   */
  readonly baseHead?: string;
  readonly operation: PullRequestOperation;
  readonly pullRequest: number;
}

/**
 * Defines the key that names a unit on the command line and in the plan's JSON: a pull request
 * number and an operation, followed by `@` and the base head where the request names one.
 */
export type OperationUnitKey =
  | `${number}:${PullRequestOperation}@${string}`
  | `${number}:${PullRequestOperation}`;

/**
 * Defines the name of the background session a unit runs in: `pr-`, the pull request number and the
 * operation, followed by the shortened base head where the unit's request names one.
 */
export type OperationSessionName =
  | `pr-${number}-${PullRequestOperation}-${string}`
  | `pr-${number}-${PullRequestOperation}`;

/**
 * Defines what an operation unit is built from.
 */
export interface OperationUnitOptions extends OperationRequest {
  /**
   * The resolver of the units a unit waits on.
   */
  readonly prerequisitesOf: (unit: OperationUnit) => readonly OperationUnit[];
  /**
   * The slots the unit takes where it reads, or `undefined` for the default of one.
   */
  readonly readerSlots: number | undefined;
}

/**
 * Defines an operation unit as the plan's JSON prints it.
 */
export interface OperationUnitJson {
  readonly key: OperationUnitKey;
  readonly kind: OperationKind;
  readonly operation: PullRequestOperation;
  readonly pullRequest: number;
  readonly sessionName: OperationSessionName;
  readonly slots: number;
  /**
   * The keys of the units the unit waits on.
   */
  readonly waitsOn: readonly OperationUnitKey[];
}

/**
 * Defines the requests and pull request facts the units of a plan are resolved from.
 */
export interface OperationUnitsOptions {
  /**
   * The units already done.
   */
  readonly done: readonly OperationRequest[];
  /**
   * The reader slots a reading unit takes, keyed by the number of its pull request.
   */
  readonly readerSlots: ReadonlyMap<number, number>;
  /**
   * The units to plan, in the order they start.
   */
  readonly requested: readonly OperationRequest[];
  /**
   * The units already running.
   */
  readonly running: readonly OperationRequest[];
  /**
   * The stack orderings that decide what a unit waits on below its pull request.
   */
  readonly stacks: IStackOrderings;
  /**
   * The state of each pull request a requested or running unit names.
   */
  readonly states: readonly PullRequestStateFacts[];
  /**
   * The numbers of other authors' pull requests the developer took over, absent where none.
   */
  readonly takeovers?: readonly number[];
}

/**
 * Defines the requests and the stacked pairs the pull requests below the restacked ones are
 * resolved from.
 */
export interface OperationRestackOptions {
  readonly requested: readonly OperationRequest[];
  readonly stacks: readonly OperationStackPair[];
}

/**
 * Defines what each restack request is filled with the head of its base from.
 */
export interface OperationBaseHeadsOptions extends OperationRestackOptions {
  readonly states: readonly PullRequestStateFacts[];
}

/**
 * Defines what the pull requests another session has taken up since their units started are found
 * from, with the session that asks.
 */
export interface OperationMovedPullRequestsOptions extends Pick<
  OperationUnitsOptions,
  'done' | 'running' | 'states'
> {
  readonly session: string;
}

/**
 * Defines the requested units, split into those an operation plan schedules and those it refuses.
 */
export interface OperationUnitPlacement {
  /**
   * The writing units on another author's pull request that the developer did not take over.
   */
  readonly refused: readonly OperationUnit[];
  /**
   * The units to schedule, in the order they start.
   */
  readonly requested: readonly OperationUnit[];
}

/**
 * Defines the units of an operation plan and the pull request facts they are planned over.
 */
export interface IOperationUnits {
  /**
   * The units already done.
   */
  readonly done: readonly OperationUnit[];
  /**
   * The writing units on another author's pull request, which the plan refuses.
   */
  readonly refused: readonly OperationUnit[];
  /**
   * The units to plan, in the order they start, each named once.
   */
  readonly requested: readonly OperationUnit[];
  /**
   * The units already running.
   */
  readonly running: readonly OperationUnit[];
  /**
   * Resolves the state of a pull request that a requested or running unit names.
   *
   * @throws {Error} Where the plan was given no state for the pull request.
   */
  stateOf(pullRequest: number): PullRequestStateFacts;
  /**
   * Resolves the units the unit waits on that are not yet done.
   */
  unfinishedPrerequisitesOf(unit: OperationUnit): readonly OperationUnit[];
}
