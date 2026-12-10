import { ReviewParallelMode } from '../../reviews/classifications/constants.mts';

/**
 * Defines whether an operation reads a pull request or writes to its branch.
 */
export const OperationKind = Object.freeze({
  Reading: 'reading',
  Writing: 'writing',
} as const);

export type OperationKind = (typeof OperationKind)[keyof typeof OperationKind];

/**
 * Defines the slots a reading unit takes where the run names none for its pull request.
 */
export const DefaultReaderSlots = 1;

/**
 * Defines the slots a writing unit takes.
 */
export const WriterSlots = 1;

/**
 * Defines what the slot cap counts under each {@link ReviewParallelMode}.
 */
export const OperationCapUnits = {
  [ReviewParallelMode.Agents]: 'subagents',
  [ReviewParallelMode.Auto]: 'subagents',
  [ReviewParallelMode.Pool]: 'subagents',
  [ReviewParallelMode.Sessions]: 'sessions',
} as const satisfies Record<ReviewParallelMode, string>;

/**
 * Defines the place an operation plan gives a requested unit.
 */
export const OperationStatus = Object.freeze({
  /**
   * The place of a unit that waits for slots, a writer or its prerequisites.
   */
  Queued: 'queued',
  /**
   * The place of a writing unit on another author's pull request, which is never written.
   */
  Refused: 'refused',
  /**
   * The place of a unit that starts now.
   */
  Start: 'start',
} as const);

/**
 * Defines the place an operation plan gives a requested unit, as one of the
 * {@link OperationStatus} values.
 */
export type OperationStatus = (typeof OperationStatus)[keyof typeof OperationStatus];

/**
 * Defines the title of the section of the plan's text that lists the units of each
 * {@link OperationStatus}.
 */
export const OperationStatusTitles = {
  [OperationStatus.Queued]: 'queued, in order',
  [OperationStatus.Refused]: 'refused',
  [OperationStatus.Start]: 'start now',
} as const satisfies Record<OperationStatus, string>;

/**
 * Defines the order the plan's text lists its sections of units in.
 */
export const OperationStatusOrder = Object.freeze([
  OperationStatus.Start,
  OperationStatus.Queued,
  OperationStatus.Refused,
] as const satisfies readonly OperationStatus[]);

/**
 * Defines where a pull request's rebase falls against the address of its findings.
 */
export const RebaseOrder = Object.freeze({
  /**
   * A rebase that runs after the address.
   */
  After: 'after',
  /**
   * A rebase that runs before the address.
   */
  Before: 'before',
  /**
   * No rebase beside the address.
   */
  None: 'none',
} as const);

/**
 * Defines where a rebase falls against an address, as one of the {@link RebaseOrder} values.
 */
export type RebaseOrder = (typeof RebaseOrder)[keyof typeof RebaseOrder];

/**
 * Defines the indent before each shared path in the lines of a stack ordering.
 */
export const StackOrderingPathIndent = '    ';

/**
 * Defines what a queued unit waits for.
 */
export const OperationQueueReasonKind = Object.freeze({
  Behind: 'behind',
  Cap: 'cap',
  WaitsOn: 'waits-on',
  Writer: 'writer',
} as const);

export type OperationQueueReasonKind =
  (typeof OperationQueueReasonKind)[keyof typeof OperationQueueReasonKind];

/**
 * Defines what admitting a request to a slot fill came to.
 */
export const SlotOutcomeKind = Object.freeze({
  Behind: 'behind',
  Cap: 'cap',
  Lock: 'lock',
  Started: 'started',
} as const);

export type SlotOutcomeKind = (typeof SlotOutcomeKind)[keyof typeof SlotOutcomeKind];

/**
 * Defines the word the plan's text prints for a section that lists no unit.
 */
export const OperationAbsentWord = 'none';

/**
 * Defines the pattern of the key that names a unit: a pull request number and an operation, with
 * the base head the request names after an `@` where it names one.
 */
export const OperationUnitKeyPattern =
  /^(?<pullRequest>[1-9]\d*):(?<operation>[a-z-]+)(?:@(?<baseHead>[0-9a-f]{7,64}))?$/u;

/**
 * Defines the leading characters of a base head that the name of a unit's session carries.
 */
export const OperationBaseHeadSessionLength = 7;
